/* =============================================================
 * DATABASE TABLES (Cloudflare D1 / SQLite), written with Drizzle.
 *
 * After changing this file:
 *   npm run db:generate          → writes a new SQL file in /migrations
 *   npm run db:migrate:local     → applies it to your local test DB
 *   npm run db:migrate:remote    → applies it to the live DB
 *
 * Never edit an old migration file that was already applied.
 *
 * Safety: the CHECK constraints below are a second line of defence.
 * Zod (shared/schemas.ts) checks data in the code; these make the
 * database itself refuse bad rows, even if a code bug slips through.
 * ============================================================= */

import { sql } from "drizzle-orm";
import { check, index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import type { WorkStat, SiteSettings } from "../shared/schemas";
import { GEAR_CATEGORIES, BOOKING_STATUSES } from "../shared/schemas";
import { CONTACT_METHODS, ENQUIRY_STATUSES, STAT_METRICS } from "../shared/enquiries";

const now = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;
const inList = (values: readonly string[]) => sql.raw(values.map((v) => `'${v}'`).join(", "));

/* ---------- Gear ---------- */

export const gear = sqliteTable(
  "gear",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    family: text("family").notNull(),
    category: text("category", { enum: GEAR_CATEGORIES }).notNull(),
    shortSpec: text("short_spec").notNull(),
    description: text("description").notNull(),
    image: text("image").notNull(),
    pricePerDay: integer("price_per_day").notNull().default(0),
    quantity: integer("quantity").notNull().default(1),
    sortOrder: integer("sort_order").notNull().default(0),
    visible: integer("visible", { mode: "boolean" }).notNull().default(true),
    createdAt: text("created_at").notNull().default(now),
    updatedAt: text("updated_at").notNull().default(now),
  },
  (t) => [
    check("gear_category_ck", sql`${t.category} IN (${inList(GEAR_CATEGORIES)})`),
    check("gear_price_ck", sql`${t.pricePerDay} >= 0`),
    check("gear_quantity_ck", sql`${t.quantity} BETWEEN 1 AND 99`),
    index("gear_category_order_idx").on(t.category, t.sortOrder),
  ],
);

/* ---------- Work / portfolio ---------- */

export const workCategories = sqliteTable("work_categories", {
  slug: text("slug").primaryKey(),
  title: text("title").notNull(),
  tagline: text("tagline").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: text("created_at").notNull().default(now),
  updatedAt: text("updated_at").notNull().default(now),
});

export const workItems = sqliteTable(
  "work_items",
  {
    id: text("id").primaryKey(),
    // A category with videos in it can't be deleted by accident
    categorySlug: text("category_slug")
      .notNull()
      .references(() => workCategories.slug, { onDelete: "restrict", onUpdate: "cascade" }),
    title: text("title").notNull(),
    subtitle: text("subtitle").notNull(),
    videoSrc: text("video_src"),
    posterSrc: text("poster_src"),
    client: text("client"),
    headline: text("headline"),
    year: text("year"),
    description: text("description"),
    stats: text("stats", { mode: "json" }).$type<WorkStat[]>(),
    role: text("role"),
    channels: text("channels"),
    accent: text("accent"),
    link: text("link"),
    sortOrder: integer("sort_order").notNull().default(0),
    visible: integer("visible", { mode: "boolean" }).notNull().default(true),
    createdAt: text("created_at").notNull().default(now),
    updatedAt: text("updated_at").notNull().default(now),
  },
  (t) => [index("work_items_category_order_idx").on(t.categorySlug, t.sortOrder)],
);

/* ---------- Site settings (one row, key = "site") ---------- */

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value", { mode: "json" }).$type<SiteSettings>().notNull(),
  updatedAt: text("updated_at").notNull().default(now),
});

/* ---------- Bookings ----------
 * One booking = one customer, one date range, one or more gear lines.
 * Only "confirmed" bookings block the calendar (see BLOCKING_STATUSES).
 */

export const bookings = sqliteTable(
  "bookings",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    status: text("status", { enum: BOOKING_STATUSES }).notNull().default("pending"),
    source: text("source", { enum: ["website", "manual"] }).notNull().default("website"),
    /** Inclusive dates, "YYYY-MM-DD" */
    startDate: text("start_date").notNull(),
    endDate: text("end_date").notNull(),
    customerName: text("customer_name").notNull(),
    customerPhone: text("customer_phone"),
    customerEmail: text("customer_email"),
    customerCity: text("customer_city"),
    /** Price per day × days × quantity, saved when the request comes in */
    quotedTotal: integer("quoted_total").notNull().default(0),
    adminNotes: text("admin_notes"),
    createdAt: text("created_at").notNull().default(now),
    updatedAt: text("updated_at").notNull().default(now),
  },
  (t) => [
    check("bookings_status_ck", sql`${t.status} IN (${inList(BOOKING_STATUSES)})`),
    check("bookings_source_ck", sql`${t.source} IN ('website', 'manual')`),
    check("bookings_dates_ck", sql`${t.endDate} >= ${t.startDate}`),
    check("bookings_total_ck", sql`${t.quotedTotal} >= 0`),
    index("bookings_status_dates_idx").on(t.status, t.startDate, t.endDate),
  ],
);

export const bookingItems = sqliteTable(
  "booking_items",
  {
    bookingId: integer("booking_id")
      .notNull()
      .references(() => bookings.id, { onDelete: "cascade" }),
    // Gear that has bookings can't be deleted (hide it instead)
    gearId: text("gear_id")
      .notNull()
      .references(() => gear.id, { onDelete: "restrict", onUpdate: "cascade" }),
    quantity: integer("quantity").notNull().default(1),
    /** Price per day at the time of booking, so later price changes don't rewrite old bookings */
    pricePerDay: integer("price_per_day").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.bookingId, t.gearId] }),
    check("booking_items_quantity_ck", sql`${t.quantity} BETWEEN 1 AND 99`),
    check("booking_items_price_ck", sql`${t.pricePerDay} >= 0`),
    index("booking_items_gear_idx").on(t.gearId),
  ],
);

/* ---------- Uploaded files (KV now, R2 later) ----------
 * Keeps track of every upload so storage use can be shown in the
 * admin panel and unused files can be cleaned up.
 */

export const media = sqliteTable(
  "media",
  {
    key: text("key").primaryKey(), // storage key, e.g. "gear/3f2a9c.webp" or "video/9b1c.mp4"
    kind: text("kind", { enum: ["image", "video"] }).notNull(),
    contentType: text("content_type").notNull(),
    bytes: integer("bytes").notNull(),
    originalName: text("original_name"),
    createdAt: text("created_at").notNull().default(now),
  },
  (t) => [
    check("media_kind_ck", sql`${t.kind} IN ('image', 'video')`),
    check("media_bytes_ck", sql`${t.bytes} >= 0`),
  ],
);

/* ---------- Admin login lockout ----------
 * Counts wrong passwords per visitor IP (and one "global" row) so
 * password guessing is stopped after a few tries. See admin/worker/auth.ts.
 */

export const loginAttempts = sqliteTable(
  "login_attempts",
  {
    key: text("key").primaryKey(), // "ip:1.2.3.4" or "global"
    failures: integer("failures").notNull().default(0),
    windowStart: integer("window_start").notNull(), // unix ms when counting started
  },
  (t) => [check("login_attempts_failures_ck", sql`${t.failures} >= 0`)],
);

/* ---------- Rental enquiries (orders from the website cart) ----------
 * One enquiry = one visitor's cart. Prices are copied in when it
 * arrives, so later price changes don't rewrite old orders.
 * Gear lines keep the gear's name, so deleting gear later is fine.
 */

export const enquiries = sqliteTable(
  "enquiries",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    status: text("status", { enum: ENQUIRY_STATUSES }).notNull().default("new"),
    customerName: text("customer_name").notNull(),
    customerEmail: text("customer_email").notNull(),
    customerCity: text("customer_city").notNull(),
    customerPhone: text("customer_phone"),
    contactMethod: text("contact_method", { enum: CONTACT_METHODS }).notNull(),
    /** Total units across all lines */
    itemCount: integer("item_count").notNull().default(0),
    /** Σ price per day × days × quantity (gear with no price counts as 0) */
    quotedTotal: integer("quoted_total").notNull().default(0),
    adminNotes: text("admin_notes"),
    createdAt: text("created_at").notNull().default(now),
    updatedAt: text("updated_at").notNull().default(now),
  },
  (t) => [
    check("enquiries_status_ck", sql`${t.status} IN (${inList(ENQUIRY_STATUSES)})`),
    check("enquiries_method_ck", sql`${t.contactMethod} IN (${inList(CONTACT_METHODS)})`),
    check("enquiries_total_ck", sql`${t.quotedTotal} >= 0`),
    index("enquiries_created_idx").on(t.createdAt),
    index("enquiries_status_idx").on(t.status),
  ],
);

export const enquiryItems = sqliteTable(
  "enquiry_items",
  {
    enquiryId: integer("enquiry_id")
      .notNull()
      .references(() => enquiries.id, { onDelete: "cascade" }),
    gearId: text("gear_id").notNull(),
    gearName: text("gear_name").notNull(),
    category: text("category", { enum: GEAR_CATEGORIES }).notNull(),
    quantity: integer("quantity").notNull(),
    days: integer("days").notNull(),
    pricePerDay: integer("price_per_day").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.enquiryId, t.gearId] }),
    check("enquiry_items_quantity_ck", sql`${t.quantity} BETWEEN 1 AND 99`),
    check("enquiry_items_days_ck", sql`${t.days} BETWEEN 1 AND 365`),
    check("enquiry_items_price_ck", sql`${t.pricePerDay} >= 0`),
    index("enquiry_items_gear_idx").on(t.gearId),
  ],
);

/* ---------- Analytics: daily counters ----------
 * One row per day + metric (+ gear for "cart_add"). No cookies and
 * no personal data: just counts.
 *   view      → a page load
 *   visitor   → first visit of a browser that day (see daily_visitors)
 *   cart_add  → "Rent to cart" pressed (gear_id says which)
 */

export const dailyStats = sqliteTable(
  "daily_stats",
  {
    day: text("day").notNull(), // "YYYY-MM-DD", India time
    metric: text("metric", { enum: STAT_METRICS }).notNull(),
    gearId: text("gear_id").notNull().default(""),
    count: integer("count").notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.day, t.metric, t.gearId] }),
    check("daily_stats_metric_ck", sql`${t.metric} IN (${inList(STAT_METRICS)})`),
    check("daily_stats_count_ck", sql`${t.count} >= 0`),
  ],
);

/**
 * Unique visitors: a one-way hash of (day + IP + browser). The IP
 * itself is never stored, and rows older than 2 days are deleted.
 */
export const dailyVisitors = sqliteTable(
  "daily_visitors",
  {
    day: text("day").notNull(),
    hash: text("hash").notNull(),
  },
  (t) => [primaryKey({ columns: [t.day, t.hash] })],
);

/* ---------- Rate limits for the public website forms ---------- */

export const rateLimits = sqliteTable("rate_limits", {
  key: text("key").primaryKey(), // e.g. "enquiry:<hash>"
  count: integer("count").notNull().default(0),
  windowStart: integer("window_start").notNull(), // unix ms
});

export type GearRow = typeof gear.$inferSelect;
export type EnquiryRow = typeof enquiries.$inferSelect;
export type EnquiryItemRow = typeof enquiryItems.$inferSelect;
export type WorkCategoryRow = typeof workCategories.$inferSelect;
export type WorkItemRow = typeof workItems.$inferSelect;
export type BookingRow = typeof bookings.$inferSelect;
export type BookingItemRow = typeof bookingItems.$inferSelect;