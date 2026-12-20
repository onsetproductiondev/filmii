/* =============================================================
 * PUBLIC WORKER — onsetproduction.filmss.workers.dev
 *
 * Mostly READ-ONLY. Visitors can't change gear, prices or files;
 * all of that goes through the separate admin Worker, which needs
 * the admin login. The only writes allowed here are the two small,
 * validated ones in public-writes.ts (cart enquiry + visit counter).
 *
 *   GET  /api/health        → { ok: true }
 *   GET  /api/content       → gear, work, settings (live site data)
 *   POST /api/enquiries     → save a rental cart enquiry (an order)
 *   POST /api/track         → count a page view / "Rent to cart" press
 *   GET  /media/<key>       → a photo or video uploaded from the admin panel
 *   everything else         → the static site in /out (unchanged)
 *
 * Only /api/* and /media/* reach this code (see "run_worker_first"
 * in wrangler.jsonc); the site's pages are served straight from
 * the static files.
 * ============================================================= */

import { drizzle } from "drizzle-orm/d1";
import * as schema from "../db/schema";
import { ContentError, loadContentSnapshot } from "../db/content";
import { serveMedia } from "../db/media-store";
import { assertFromThisSite, createEnquiry, PublicError, track } from "./public-writes";

export interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  /** Uploaded photos and videos (same KV namespace the admin Worker writes to). */
  MEDIA_KV: KVNamespace;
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
    // Short cache: the site picks up admin changes within ~30 seconds
    return json(snapshot, 200, { "Cache-Control": "public, max-age=30" });
  } catch (err) {
    if (err instanceof ContentError) {
      // Bad data in the DB: say where, so the log points to the row
      console.error(err.message);
      return json({ error: "Content is invalid", detail: err.message }, 500);
    }
    throw err;
  }
}

/* ---------- /media/<key> ---------- */

async function handleMedia(request: Request, env: Env, key: string): Promise<Response> {
  // serveMedia checks the key format and returns null for bad or missing keys
  const response = await serveMedia(env.MEDIA_KV, key, SECURITY_HEADERS, request);
  return response ?? notFound();
}

/* ---------- Writes (POST) ---------- */

async function handlePost(request: Request, env: Env, url: URL): Promise<Response> {
  const { pathname } = url;
  if (pathname !== "/api/enquiries" && pathname !== "/api/track") {
    return json({ error: "Method not allowed" }, 405, { Allow: "GET, HEAD" });
  }

  assertFromThisSite(request, url);
  const db = drizzle(env.DB, { schema });

  if (pathname === "/api/enquiries") {
    const { id } = await createEnquiry(db, env.DB, request);
    return json({ ok: true, id }, 201);
  }

  await track(db, env.DB, request);
  return new Response(null, { status: 204, headers: SECURITY_HEADERS });
}

/* ---------- Router ---------- */

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;
    const isApi = pathname.startsWith("/api/");
    const isMedia = pathname.startsWith("/media/");

    if (!isApi && !isMedia) return env.ASSETS.fetch(request);

    try {
      if (request.method === "POST" && isApi) return await handlePost(request, env, url);

      if (request.method !== "GET" && request.method !== "HEAD") {
        return json({ error: "Method not allowed" }, 405, { Allow: "GET, HEAD" });
      }

      if (pathname === "/api/health") return json({ ok: true });
      if (pathname === "/api/content") return await handleContent(env);
      if (isMedia) {
        let key: string;
        try {
          key = decodeURIComponent(pathname.slice("/media/".length));
        } catch {
          return notFound(); // malformed %-encoding
        }
        return await handleMedia(request, env, key);
      }
      return notFound();
    } catch (err) {
      if (err instanceof PublicError) {
        return json({ error: err.message, ...(err.fields ? { fields: err.fields } : {}) }, err.status);
      }
      // Never leak stack traces to visitors; the full error is in the Worker logs
      console.error("Unhandled error", pathname, err);
      return json({ error: "Something went wrong" }, 500);
    }
  },
} satisfies ExportedHandler<Env>;
