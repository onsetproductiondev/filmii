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
 *   GET    /api/dashboard?days=30 → totals, orders and analytics
 *   GET    /api/gear              → all gear (hidden items too)
 *   POST   /api/gear              → add gear
 *   PUT    /api/gear/:id          → edit gear
 *   DELETE /api/gear/:id          → delete gear (refused if it has bookings)
 *   GET    /api/enquiries         → orders from the website cart   (orders.ts)
 *   PATCH  /api/enquiries/:id     → change an order's status/notes
 *   DELETE /api/enquiries/:id     → delete an order
 *   POST   /api/enquiries/:id/calendar → put an order on the calendar (reservations.ts)
 *   GET    /api/reservations      → calendar bookings in a date range
 *   POST   /api/reservations      → add a booking / blocked time
 *   PUT    /api/reservations/:id  → edit a booking
 *   DELETE /api/reservations/:id  → remove a booking
 *   GET    /api/messages          → Inbox: website form messages   (messages.ts)
 *   PATCH  /api/messages/:id      → change a message's status / notes
 *   DELETE /api/messages/:id      → delete a message
 *   GET    /api/work              → work cards + categories         (work.ts)
 *   POST   /api/work              → add a work card
 *   PUT    /api/work/:id          → edit a work card
 *   DELETE /api/work/:id          → delete a work card
 *   GET    /api/rates             → "Plan your production" rates    (rates.ts)
 *   PUT    /api/rates             → save the rates
 *   POST   /api/uploads/image     → upload a photo                   (media.ts)
 *   POST   /api/uploads/video     → upload a video (max 25 MB)
 *   GET    /api/media?kind=video  → uploaded videos
 *   DELETE /api/media/<key>       → delete an uploaded file
 *   GET    /media/<key>           → photo / video preview
 *   everything else               → the admin panel (admin/dist)
 * ============================================================= */

import { drizzle } from "drizzle-orm/d1";
import { asc, eq } from "drizzle-orm";
import * as schema from "../../db/schema";
import { gearFromRow, type DB } from "../../db/content";
import { serveMedia } from "../../db/media-store";
import { SiteSettingsSchema, SlugSchema, type Gear } from "../../shared/schemas";
import { GearCreateSchema, GearUpdateSchema, LoginRequestSchema, type GearUpdate } from "../../shared/admin-api";
import { authenticate, AuthError, clearSessionCookie, login, type Admin, type AuthEnv } from "./auth";
import { assertSameOrigin, dbErrorKind, HttpError, json, nowIso, parseOr400, readJson } from "./http";
import { handleOrders } from "./orders";
import { handleDashboard } from "./dashboard";
import { deleteMediaFile, listMedia, uploadImage, uploadVideo } from "./media";
import { handleRates } from "./rates";
import { handleReservations } from "./reservations";
import { handleMessages } from "./messages";
import { handleWork } from "./work";

export interface Env extends AuthEnv {
  ASSETS: Fetcher;
  DB: D1Database;
  MEDIA_KV: KVNamespace;
  /** e.g. "https://onsetproduction.filmss.workers.dev" (for photo previews) */
  PUBLIC_SITE_URL: string;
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
    pricePerHour: g.pricePerHour,
    minHours: g.minHours,
    quantity: g.quantity,
    sortOrder: g.sortOrder,
    visible: g.visible,
  };
}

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
  // Old uploaded photos are NOT deleted here, so a page that is still
  // open somewhere keeps working. Unused files can be removed later.
  return json({ gear: await getGear(db, id) });
}

async function deleteGear(db: DB, id: string): Promise<Response> {
  try {
    const result = await db.delete(schema.gear).where(eq(schema.gear.id, id)).returning({ id: schema.gear.id });
    if (result.length === 0) throw new HttpError(404, "Gear not found");
  } catch (err) {
    if (dbErrorKind(err) === "foreign-key") {
      throw new HttpError(409, "This item has bookings on the calendar, so it can't be deleted. Hide it instead.");
    }
    throw err;
  }
  return json({ ok: true });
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
  if (path === "/api/dashboard" && method === "GET") return handleDashboard(db, url);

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

  const bookings = await handleReservations(db, request, url);
  if (bookings) return bookings;

  const orders = await handleOrders(db, request, url);
  if (orders) return orders;

  const inbox = await handleMessages(db, request, url);
  if (inbox) return inbox;

  const work = await handleWork(db, request, url);
  if (work) return work;

  if (path === "/api/rates") return handleRates(db, request);

  if (path === "/api/uploads/image" && method === "POST") return uploadImage(db, env.MEDIA_KV, request, url);
  if (path === "/api/uploads/video" && method === "POST") return uploadVideo(db, env.MEDIA_KV, request);
  if (path === "/api/media" && method === "GET") return listMedia(db, url);
  if (path.startsWith("/api/media/") && method === "DELETE") {
    let key: string;
    try {
      key = decodeURIComponent(path.slice("/api/media/".length));
    } catch {
      throw new HttpError(400, "Invalid file");
    }
    return deleteMediaFile(db, env.MEDIA_KV, key);
  }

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
      `media-src 'self' blob: ${site}`.trim(),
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

      let key: string;
      try {
        key = decodeURIComponent(url.pathname.slice("/media/".length));
      } catch {
        return json({ error: "Not found" }, 404);
      }
      return (
        (await serveMedia(env.MEDIA_KV, key, { "Cache-Control": "private, max-age=3600" }, request)) ??
        json({ error: "Not found" }, 404)
      );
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
