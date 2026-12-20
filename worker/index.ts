/* =============================================================
 * PUBLIC WORKER — onsetproduction.filmss.workers.dev
 *
 * READ-ONLY by design. Nothing here can change the database or
 * the uploaded files; all writes go through the separate admin
 * Worker, which sits behind Cloudflare Access.
 *
 *   GET /api/health        → { ok: true }
 *   GET /api/content       → gear, work, settings (used at build time)
 *   GET /media/<key>       → an uploaded image/video from R2
 *   everything else        → the static site in /out (unchanged)
 *
 * Only /api/* and /media/* reach this code (see "run_worker_first"
 * in wrangler.jsonc); the site's pages are served straight from
 * the static files.
 * ============================================================= */

import { drizzle } from "drizzle-orm/d1";
import * as schema from "../db/schema";
import { ContentError, loadContentSnapshot } from "../db/content";

export interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  MEDIA: R2Bucket;
}

/* ---------- Response helpers ---------- */

const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Cross-Origin-Resource-Policy": "same-origin",
};

function json(body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...SECURITY_HEADERS,
      ...extra,
    },
  });
}

const notFound = () => json({ error: "Not found" }, 404);

/* ---------- /api/content ---------- */

async function handleContent(env: Env): Promise<Response> {
  const db = drizzle(env.DB, { schema });
  try {
    const snapshot = await loadContentSnapshot(db);
    // Short cache: the build reads this right after the admin saves
    return json(snapshot, 200, { "Cache-Control": "public, max-age=30" });
  } catch (err) {
    if (err instanceof ContentError) {
      // Bad data in the DB: say where, so the build log points to the row
      console.error(err.message);
      return json({ error: "Content is invalid", detail: err.message }, 500);
    }
    throw err;
  }
}

/* ---------- /media/<key> ---------- */

/** Keys created by the admin panel look like "gear/3f2a9c1e.webp" or "work/9b1c.mp4". */
const MEDIA_KEY = /^(gear|work|site)\/[a-z0-9][a-z0-9_-]{0,80}\.(webp|png|jpg|jpeg|avif|mp4|webm)$/;

async function handleMedia(request: Request, env: Env, key: string): Promise<Response> {
  if (!MEDIA_KEY.test(key)) return notFound();

  // Passing the request headers lets R2 handle Range (video seeking) and If-None-Match
  const object = await env.MEDIA.get(key, {
    range: request.headers,
    onlyIf: request.headers,
  });
  if (object === null) return notFound();

  const headers = new Headers(SECURITY_HEADERS);
  object.writeHttpMetadata(headers);
  headers.set("ETag", object.httpEtag);
  headers.set("Accept-Ranges", "bytes");
  // Upload keys are random and never reused, so files can be cached forever
  headers.set("Cache-Control", "public, max-age=31536000, immutable");

  // onlyIf matched (browser already has this version)
  if (!("body" in object)) return new Response(null, { status: 304, headers });

  if (object.range && request.headers.has("Range")) {
    const r = object.range as { offset?: number; length?: number; suffix?: number };
    const start = r.suffix !== undefined ? object.size - r.suffix : (r.offset ?? 0);
    const length = r.suffix !== undefined ? r.suffix : (r.length ?? object.size - start);
    headers.set("Content-Range", `bytes ${start}-${start + length - 1}/${object.size}`);
    headers.set("Content-Length", String(length));
    return new Response(object.body, { status: 206, headers });
  }

  headers.set("Content-Length", String(object.size));
  return new Response(object.body, { status: 200, headers });
}

/* ---------- Router ---------- */

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;
    const isApi = pathname.startsWith("/api/");
    const isMedia = pathname.startsWith("/media/");

    if (!isApi && !isMedia) return env.ASSETS.fetch(request);

    // Read-only Worker: refuse every method that could change something
    if (request.method !== "GET" && request.method !== "HEAD") {
      return json({ error: "Method not allowed" }, 405, { Allow: "GET, HEAD" });
    }

    try {
      if (pathname === "/api/health") return json({ ok: true });
      if (pathname === "/api/content") return await handleContent(env);
      if (isMedia) return await handleMedia(request, env, decodeURIComponent(pathname.slice("/media/".length)));
      return notFound();
    } catch (err) {
      // Never leak stack traces to visitors; the full error is in the Worker logs
      console.error("Unhandled error", pathname, err);
      return json({ error: "Something went wrong" }, 500);
    }
  },
} satisfies ExportedHandler<Env>;