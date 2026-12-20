/* =============================================================
 * ADMIN WORKER — onsetproduction-admin.filmss.workers.dev
 *
 * The ONLY place that can change the database or upload files.
 * Every /api and /media request needs a valid login session
 * (see auth.ts), except login and logout themselves. The panel's
 * page files are just the app shell (no data) and load freely.
 *
 *   POST   /api/login             → email + password, sets the session cookie
 *   POST   /api/logout            → clears the session cookie
 *   GET    /api/me                → who is logged in
 *   GET    /api/gear              → all gear (hidden items too)
 *   POST   /api/gear              → add gear
 *   PUT    /api/gear/:id          → edit gear
 *   DELETE /api/gear/:id          → delete gear (refused if it has bookings)
 *   POST   /api/uploads/image     → upload a photo (multipart, field "file")
 *   GET    /media/<key>           → photo preview
 *   everything else               → the admin panel (admin/dist)
 * ============================================================= */

import { drizzle } from "drizzle-orm/d1";
import { asc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import * as schema from "../../db/schema";
import { gearFromRow, type DB } from "../../db/content";
import { newMediaKey, putMedia, serveMedia, sniffImage } from "../../db/media-store";
import { SiteSettingsSchema, SlugSchema, type Gear } from "../../shared/schemas";
import { GearCreateSchema, GearUpdateSchema, LoginRequestSchema, MAX_IMAGE_BYTES, type GearUpdate } from "../../shared/admin-api";
import { authenticate, AuthError, clearSessionCookie, login, type Admin, type AuthEnv } from "./auth";

export interface Env extends AuthEnv {
  ASSETS: Fetcher;
  DB: D1Database;
  MEDIA_KV: KVNamespace;
  /** e.g. "https://onsetproduction.filmss.workers.dev" (for photo previews) */
  PUBLIC_SITE_URL: string;
}

/* ---------- Errors and responses ---------- */

class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly fields?: Record<string, string>,
  ) {
    super(message);
  }
}

const API_HEADERS: Record<string, string> = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

function json(body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...API_HEADERS, ...extra } });
}

/** Turns Zod issues into { fieldName: message } for the form. */
function fieldErrors(error: z.ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_";
    fields[key] ??= issue.message;
  }
  return fields;
}

function parseOr400<T>(schemaToUse: z.ZodType<T>, data: unknown): T {
  const result = schemaToUse.safeParse(data);
  if (!result.success) throw new HttpError(400, "Please fix the highlighted fields", fieldErrors(result.error));
  return result.data;
}

/** Reads a JSON body, max 64 KB. */
async function readJson(request: Request): Promise<unknown> {
  if (!(request.headers.get("Content-Type") ?? "").startsWith("application/json")) {
    throw new HttpError(415, "Expected JSON");
  }
  const text = await request.text();
  if (text.length > 64 * 1024) throw new HttpError(413, "Request is too large");
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, "Invalid JSON");
  }
}

/**
 * Blocks cross-site requests: a page on another site can't make the
 * logged-in browser send changes here. Browsers always send Origin
 * on POST/PUT/DELETE, and it must be this admin site.
 */
function assertSameOrigin(request: Request, url: URL): void {
  const origin = request.headers.get("Origin");
  if (origin !== url.origin) throw new HttpError(403, "Blocked: request did not come from the admin panel");
}

/** D1 reports constraint problems in the error message. */
function dbErrorKind(err: unknown): "unique" | "foreign-key" | "check" | null {
  const text = String(err instanceof Error ? `${err.message} ${String(err.cause ?? "")}` : err);
  if (text.includes("UNIQUE constraint failed") || text.includes("PRIMARY KEY")) return "unique";
  if (text.includes("FOREIGN KEY constraint failed")) return "foreign-key";
  if (text.includes("CHECK constraint failed")) return "check";
  return null;
}

/* ---------- Gear ---------- */

function gearValues(g: GearUpdate) {
  return {
    name: g.name,
    family: g.family,
    category: g.category,
    shortSpec: g.shortSpec,
    description: g.description,
    image: g.image,
    pricePerDay: g.pricePerDay,
    quantity: g.quantity,
    sortOrder: g.sortOrder,
    visible: g.visible,
  };
}

const nowIso = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;

async function listGear(db: DB): Promise<Gear[]> {
  const rows = await db.select().from(schema.gear).orderBy(asc(schema.gear.sortOrder), asc(schema.gear.name));
  return rows.map(gearFromRow);
}

async function getGear(db: DB, id: string): Promise<Gear> {
  const row = await db.select().from(schema.gear).where(eq(schema.gear.id, id)).get();
  if (!row) throw new HttpError(404, "Gear not found");
  return gearFromRow(row);
}

async function createGear(db: DB, body: unknown): Promise<Response> {
  const input = parseOr400(GearCreateSchema, body);
  try {
    await db.insert(schema.gear).values({ id: input.id, ...gearValues(input) });
  } catch (err) {
    if (dbErrorKind(err) === "unique") {
      throw new HttpError(409, "That ID is already used", { id: "Another item already has this ID" });
    }
    throw err;
  }
  return json({ gear: await getGear(db, input.id) }, 201);
}

async function updateGear(db: DB, id: string, body: unknown): Promise<Response> {
  const input = parseOr400(GearUpdateSchema, body);
  const result = await db
    .update(schema.gear)
    .set({ ...gearValues(input), updatedAt: nowIso })
    .where(eq(schema.gear.id, id))
    .returning({ id: schema.gear.id });
  if (result.length === 0) throw new HttpError(404, "Gear not found");
  // Old uploaded photos are NOT deleted here: the live site may still
  // show them until the next publish. A cleanup tool comes later.
  return json({ gear: await getGear(db, id) });
}

async function deleteGear(db: DB, id: string): Promise<Response> {
  try {
    const result = await db.delete(schema.gear).where(eq(schema.gear.id, id)).returning({ id: schema.gear.id });
    if (result.length === 0) throw new HttpError(404, "Gear not found");
  } catch (err) {
    if (dbErrorKind(err) === "foreign-key") {
      throw new HttpError(409, "This item has bookings, so it can't be deleted. Hide it instead.");
    }
    throw err;
  }
  return json({ ok: true });
}

/* ---------- Uploads ---------- */

async function uploadImage(db: DB, env: Env, request: Request): Promise<Response> {
  const length = Number(request.headers.get("Content-Length") ?? "0");
  if (length > MAX_IMAGE_BYTES + 64 * 1024) throw new HttpError(413, "Photo is too large (max 5 MB)");

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    throw new HttpError(400, "Expected a file upload");
  }
  const file = form.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "No file in the upload");
  if (file.size === 0) throw new HttpError(400, "The file is empty");
  if (file.size > MAX_IMAGE_BYTES) throw new HttpError(413, "Photo is too large (max 5 MB)");

  const bytes = await file.arrayBuffer();
  // Trust the file's own bytes, not its name or the browser's label
  const type = sniffImage(new Uint8Array(bytes, 0, Math.min(16, bytes.byteLength)));
  if (!type) throw new HttpError(415, "Only WebP, PNG or JPEG photos are allowed");

  const key = newMediaKey("gear", type.ext);
  await putMedia(env.MEDIA_KV, key, bytes, type.contentType);
  await db.insert(schema.media).values({
    key,
    kind: "image",
    contentType: type.contentType,
    bytes: bytes.byteLength,
    originalName: file.name.slice(0, 200) || null,
  });

  return json({ path: `/media/${key}`, bytes: bytes.byteLength }, 201);
}

/* ---------- Me ---------- */

async function me(db: DB, env: Env, admin: Admin): Promise<Response> {
  const row = await db.select().from(schema.settings).where(eq(schema.settings.key, "site")).get();
  const settings = row ? SiteSettingsSchema.safeParse(row.value) : null;
  return json({
    email: admin.email,
    studioName: settings?.success ? settings.data.studioName : "Studio",
    publicSiteUrl: env.PUBLIC_SITE_URL,
  });
}

/* ---------- Router ---------- */

/** Login and logout: the only API routes that work without a session. */
async function handlePublicApi(request: Request, env: Env, url: URL): Promise<Response | null> {
  const path = url.pathname;
  if (path !== "/api/login" && path !== "/api/logout") return null;
  if (request.method !== "POST") throw new HttpError(405, "Method not allowed");
  assertSameOrigin(request, url);

  if (path === "/api/logout") return json({ ok: true }, 200, { "Set-Cookie": clearSessionCookie });

  const input = parseOr400(LoginRequestSchema, await readJson(request));
  const db = drizzle(env.DB, { schema });
  const { cookie } = await login(db, env, request, input);
  return json({ ok: true }, 200, { "Set-Cookie": cookie });
}

async function handleApi(request: Request, env: Env, url: URL, admin: Admin): Promise<Response> {
  const db = drizzle(env.DB, { schema });
  const { method } = request;
  const path = url.pathname;

  if (method !== "GET" && method !== "HEAD") assertSameOrigin(request, url);

  if (path === "/api/me" && method === "GET") return me(db, env, admin);

  if (path === "/api/gear") {
    if (method === "GET") return json({ gear: await listGear(db) });
    if (method === "POST") return createGear(db, await readJson(request));
    throw new HttpError(405, "Method not allowed");
  }

  const gearMatch = /^\/api\/gear\/([^/]+)$/.exec(path);
  if (gearMatch) {
    const id = parseOr400(SlugSchema, decodeURIComponent(gearMatch[1] ?? ""));
    if (method === "GET") return json({ gear: await getGear(db, id) });
    if (method === "PUT") return updateGear(db, id, await readJson(request));
    if (method === "DELETE") return deleteGear(db, id);
    throw new HttpError(405, "Method not allowed");
  }

  if (path === "/api/uploads/image" && method === "POST") return uploadImage(db, env, request);

  throw new HttpError(404, "Not found");
}

/** Security headers for the admin panel pages. */
function withPageHeaders(response: Response, env: Env): Response {
  const headers = new Headers(response.headers);
  const site = (() => {
    try {
      return new URL(env.PUBLIC_SITE_URL).origin;
    } catch {
      return "";
    }
  })();
  headers.set(
    "Content-Security-Policy",
    [
      "default-src 'self'",
      `img-src 'self' data: blob: ${site}`.trim(),
      "style-src 'self' 'unsafe-inline'",
      "script-src 'self'",
      "connect-src 'self'",
      "frame-ancestors 'none'",
      "base-uri 'none'",
      "form-action 'self'",
    ].join("; "),
  );
  headers.set("X-Frame-Options", "DENY");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "no-referrer");
  headers.set("Cache-Control", "no-store");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);
    const isApi = url.pathname.startsWith("/api/");

    const isMedia = url.pathname.startsWith("/media/");

    try {
      // The panel's page files: just the app shell, no data, so no login needed
      if (!isApi && !isMedia) return withPageHeaders(await env.ASSETS.fetch(request), env);

      // Login / logout
      if (isApi) {
        const publicResponse = await handlePublicApi(request, env, url);
        if (publicResponse) return publicResponse;
      }

      // Everything else needs a valid session
      const admin = await authenticate(request, env);

      if (isApi) return await handleApi(request, env, url, admin);

      const key = decodeURIComponent(url.pathname.slice("/media/".length));
      return (await serveMedia(env.MEDIA_KV, key, { "Cache-Control": "private, max-age=3600" })) ?? json({ error: "Not found" }, 404);
    } catch (err) {
      if (err instanceof AuthError) {
        return json({ error: err.message }, err.status, err.status === 401 ? { "Set-Cookie": clearSessionCookie } : {});
      }
      if (err instanceof HttpError) {
        return json({ error: err.message, ...(err.fields ? { fields: err.fields } : {}) }, err.status);
      }
      if (dbErrorKind(err) === "check") {
        return json({ error: "The database refused a value. Check the numbers and try again." }, 400);
      }
      console.error("Unhandled admin error", url.pathname, err);
      return json({ error: "Something went wrong. Try again." }, 500);
    }
  },
} satisfies ExportedHandler<Env>;