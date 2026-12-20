/* =============================================================
 * The ONLY two things visitors can write, both small and checked:
 *
 *   POST /api/enquiries  → the rental cart is sent (saved as an order,
 *                          with the pickup time and day/hour lines)
 *   POST /api/messages   → contact form / "Request equipment" (Inbox)
 *   POST /api/track      → a page view or "Rent to cart" press (counted)
 *
 * Safety:
 *   - Only accepted from this website (Origin check), as JSON, max 16 KB.
 *   - Every field is validated with the shared Zod schemas.
 *   - Prices come from the database, never from the browser.
 *   - Per-visitor rate limits, keyed by a one-way hash (no raw IPs stored).
 *   - A hidden "company" field catches simple spam bots.
 * ============================================================= */

import { and, eq, inArray, lt, sql } from "drizzle-orm";
import type { z } from "zod";
import * as schema from "../db/schema";
import type { DB } from "../db/content";
import { EnquiryRequestSchema, TrackEventSchema, indiaDay, type EnquiryLine, type StatMetric } from "../shared/enquiries";
import { nowIst, shiftDay } from "../shared/bookings";
import { MessageRequestSchema } from "../shared/messages";

export class PublicError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly fields?: Record<string, string>,
  ) {
    super(message);
  }
}

const MAX_BODY = 16 * 1024;

/** Orders per visitor per hour, and tracked events per visitor per hour. */
const ENQUIRY_LIMIT = { max: 5, windowMs: 60 * 60 * 1000 };
const TRACK_LIMIT = { max: 120, windowMs: 60 * 60 * 1000 };
const MESSAGE_LIMIT = { max: 8, windowMs: 60 * 60 * 1000 };

export function assertFromThisSite(request: Request, url: URL): void {
  if (request.headers.get("Origin") !== url.origin) throw new PublicError(403, "Not allowed");
}

async function readJson<T>(request: Request, schemaToUse: z.ZodType<T>): Promise<T> {
  if (!(request.headers.get("Content-Type") ?? "").startsWith("application/json")) {
    throw new PublicError(415, "Expected JSON");
  }
  const text = await request.text();
  if (text.length > MAX_BODY) throw new PublicError(413, "Request is too large");
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new PublicError(400, "Invalid JSON");
  }
  const parsed = schemaToUse.safeParse(data);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) fields[issue.path.join(".") || "_"] ??= issue.message;
    throw new PublicError(400, "Please check your details", fields);
  }
  return parsed.data;
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** A daily-changing, one-way visitor id. The IP itself is never stored. */
async function visitorHash(request: Request, day: string): Promise<string> {
  const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
  const ua = request.headers.get("User-Agent") ?? "";
  return (await sha256Hex(`${day}|${ip}|${ua}`)).slice(0, 32);
}

/**
 * Counts one hit for `key`. Returns false when the limit is reached.
 * One SQL statement: starts a new window when the old one has expired.
 */
async function allow(d1: D1Database, key: string, limit: { max: number; windowMs: number }): Promise<boolean> {
  const now = Date.now();
  const row = await d1
    .prepare(
      `INSERT INTO rate_limits (key, count, window_start) VALUES (?1, 1, ?2)
       ON CONFLICT(key) DO UPDATE SET
         count        = CASE WHEN window_start < ?3 THEN 1  ELSE count + 1 END,
         window_start = CASE WHEN window_start < ?3 THEN ?2 ELSE window_start END
       RETURNING count`,
    )
    .bind(key, now, now - limit.windowMs)
    .first<{ count: number }>();
  return (row?.count ?? 1) <= limit.max;
}

/** Same gear twice in one cart → one line (units added, longest rental kept). */
function mergeLines(lines: EnquiryLine[]): EnquiryLine[] {
  const byId = new Map<string, EnquiryLine>();
  for (const line of lines) {
    const prev = byId.get(line.gearId);
    if (!prev) {
      byId.set(line.gearId, line);
      continue;
    }
    // Mixed day + hour lines for the same gear: keep it simple, book by the day
    const unit = prev.unit === line.unit ? prev.unit : "day";
    const duration =
      prev.unit === line.unit
        ? Math.max(prev.duration, line.duration)
        : Math.max(prev.unit === "day" ? prev.duration : 1, line.unit === "day" ? line.duration : 1);
    const startAt = prev.startAt && line.startAt ? (prev.startAt < line.startAt ? prev.startAt : line.startAt) : (prev.startAt ?? line.startAt);
    byId.set(line.gearId, { gearId: line.gearId, quantity: Math.min(99, prev.quantity + line.quantity), unit, duration, startAt });
  }
  return [...byId.values()];
}

/* ---------- POST /api/enquiries ---------- */

export async function createEnquiry(db: DB, d1: D1Database, request: Request): Promise<{ id: number }> {
  const input = await readJson(request, EnquiryRequestSchema);

  // Spam bots fill every field; pretend it worked so they don't retry
  if (input.company && input.company.trim() !== "") return { id: 0 };

  const day = indiaDay();
  if (!(await allow(d1, `enquiry:${await visitorHash(request, day)}`, ENQUIRY_LIMIT))) {
    throw new PublicError(429, "Too many requests. Please call or WhatsApp us directly.");
  }

  const yesterday = shiftDay(nowIst().slice(0, 10), -1);
  const starts = [input.startAt, ...input.items.map((i) => i.startAt)].filter((v): v is string => !!v);
  if (starts.some((v) => v < yesterday)) {
    throw new PublicError(400, "Choose a pickup date that isn't in the past", { startAt: "Pick a future date" });
  }
  // The order's pickup = the earliest one in the cart
  const orderStart = starts.length > 0 ? starts.reduce((a, b) => (a < b ? a : b)) : null;

  const lines = mergeLines(input.items);
  const gearRows = await db
    .select({
      id: schema.gear.id,
      name: schema.gear.name,
      category: schema.gear.category,
      pricePerDay: schema.gear.pricePerDay,
      pricePerHour: schema.gear.pricePerHour,
      minHours: schema.gear.minHours,
    })
    .from(schema.gear)
    .where(and(inArray(schema.gear.id, lines.map((l) => l.gearId)), eq(schema.gear.visible, true)));
  const gearById = new Map(gearRows.map((g) => [g.id, g]));

  const known = lines.filter((l) => gearById.has(l.gearId));
  if (known.length === 0) throw new PublicError(400, "None of this gear is available any more. Please refresh the page.");

  const priced = known.map((l) => {
    const g = gearById.get(l.gearId)!;
    if (l.unit === "hour") {
      if (g.pricePerHour <= 0) throw new PublicError(400, `${g.name} can only be rented by the day.`);
      if (l.duration < g.minHours) throw new PublicError(400, `${g.name}: minimum ${g.minHours} hours.`);
    }
    return { ...l, name: g.name, category: g.category, rate: l.unit === "hour" ? g.pricePerHour : g.pricePerDay };
  });
  const quotedTotal = priced.reduce((sum, l) => sum + l.rate * l.quantity * l.duration, 0);
  const itemCount = priced.reduce((sum, l) => sum + l.quantity, 0);

  const [created] = await db
    .insert(schema.enquiries)
    .values({
      customerName: input.name,
      customerEmail: input.email,
      customerCity: input.city,
      customerPhone: input.phone?.trim() || null,
      contactMethod: input.method,
      startAt: orderStart,
      itemCount,
      quotedTotal,
    })
    .returning({ id: schema.enquiries.id });
  if (!created) throw new Error("Insert returned no id");

  try {
    await db.insert(schema.enquiryItems).values(
      priced.map((l) => ({
        enquiryId: created.id,
        gearId: l.gearId,
        gearName: l.name,
        category: l.category,
        quantity: l.quantity,
        unit: l.unit,
        days: l.duration,
        pricePerDay: l.rate,
        startAt: l.startAt ?? null,
      })),
    );
  } catch (err) {
    // Don't leave an order with no gear lines behind
    await db.delete(schema.enquiries).where(eq(schema.enquiries.id, created.id));
    throw err;
  }

  return { id: created.id };
}

/* ---------- POST /api/messages ---------- */

export async function createMessage(db: DB, d1: D1Database, request: Request): Promise<{ id: number }> {
  const input = await readJson(request, MessageRequestSchema);

  // Spam bots fill every field; pretend it worked so they don't retry
  if (input.company && input.company.trim() !== "") return { id: 0 };

  if (!(await allow(d1, `message:${await visitorHash(request, indiaDay())}`, MESSAGE_LIMIT))) {
    throw new PublicError(429, "Too many messages. Please call or WhatsApp us directly.");
  }

  const [created] = await db
    .insert(schema.messages)
    .values({
      source: input.source,
      name: input.name,
      email: input.email,
      phone: input.phone ?? null,
      projectType: input.source === "project" ? (input.projectType ?? null) : null,
      gear: input.gear ?? null,
      dates: input.dates ?? null,
      details: input.details ?? null,
      contactMethod: input.method,
    })
    .returning({ id: schema.messages.id });
  if (!created) throw new Error("Insert returned no id");
  return { id: created.id };
}

/* ---------- POST /api/track ---------- */

function bump(db: DB, day: string, metric: StatMetric, gearId = "") {
  return db
    .insert(schema.dailyStats)
    .values({ day, metric, gearId, count: 1 })
    .onConflictDoUpdate({
      target: [schema.dailyStats.day, schema.dailyStats.metric, schema.dailyStats.gearId],
      set: { count: sql`${schema.dailyStats.count} + 1` },
    });
}

export async function track(db: DB, d1: D1Database, request: Request): Promise<void> {
  const event = await readJson(request, TrackEventSchema);
  const day = indiaDay();
  const visitor = await visitorHash(request, day);

  // Over the limit: silently ignore (it's only analytics)
  if (!(await allow(d1, `track:${visitor}`, TRACK_LIMIT))) return;

  if (event.kind === "cart_add") {
    // Only count gear that really exists
    const exists = await db.select({ id: schema.gear.id }).from(schema.gear).where(eq(schema.gear.id, event.gearId)).get();
    if (exists) await bump(db, day, "cart_add", event.gearId);
    return;
  }

  // Page view. The first view of this visitor today also counts as a visitor.
  const inserted = await db
    .insert(schema.dailyVisitors)
    .values({ day, hash: visitor })
    .onConflictDoNothing()
    .returning({ hash: schema.dailyVisitors.hash });

  if (inserted.length > 0) await db.batch([bump(db, day, "view"), bump(db, day, "visitor")]);
  else await bump(db, day, "view");

  // Now and then, forget visitor hashes older than 2 days
  if (Math.random() < 0.02) {
    const cutoff = indiaDay(Date.now() - 2 * 86_400_000);
    await db.delete(schema.dailyVisitors).where(lt(schema.dailyVisitors.day, cutoff));
    await db.delete(schema.rateLimits).where(lt(schema.rateLimits.windowStart, Date.now() - 24 * 60 * 60 * 1000));
  }
}
