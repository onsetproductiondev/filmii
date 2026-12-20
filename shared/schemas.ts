/* =============================================================
 * SHARED SCHEMAS — the single source of truth for data shapes.
 *
 * Used by:
 *   - the public site (Next.js)       → reads content
 *   - the public Worker (worker/)     → read-only API
 *   - the admin Worker (admin/, next) → validates every write
 *
 * Every piece of data that crosses a boundary (HTTP request,
 * database row, build-time content file) is checked with these
 * schemas with `.parse()` / `.safeParse()`. If the shape is wrong,
 * it fails loudly at the boundary instead of breaking a page.
 *
 * Keep this file free of Node, browser or Cloudflare imports so
 * it runs everywhere.
 * ============================================================= */

import { z } from "zod";

/* ---------- Small building blocks ---------- */

/** URL-safe id: lowercase letters, digits and dashes. e.g. "sony-fx3" */
export const SlugSchema = z
  .string({ error: "Required" })
  .min(2, "At least 2 characters")
  .max(64, "Keep it under 64 characters")
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and dashes only");

/** Calendar date "YYYY-MM-DD" (India time, no clock time). */
export const DateSchema = z.iso.date({ error: "Use a date like 2026-12-31" });

/** Whole rupees, no paise. 0 is allowed (e.g. a free add-on). */
export const RupeesSchema = z
  .number({ error: "Enter an amount in rupees" })
  .int("Use whole rupees, no paise")
  .min(0, "Can't be negative")
  .max(10_000_000, "That amount is too high");

/** Whole number for counts and ordering, with friendly messages. */
const WholeNumber = (min: number, max: number) =>
  z
    .number({ error: "Enter a number" })
    .int("Use a whole number")
    .min(min, `Must be at least ${min}`)
    .max(max, `Must be at most ${max}`);

/** "#RRGGBB" colour. */
export const HexColorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a colour like #E1000F");

/**
 * Where a picture or video lives:
 *   "/images/gear/sony-fx3.png"  → a file shipped with the site (public/)
 *   "/media/gear/abc123.webp"    → a file uploaded to R2 from the admin panel
 *   "https://..."                → an outside link (YouTube, Vimeo...)
 * Anything else (javascript:, data:, http://) is rejected.
 */
export const AssetPathSchema = z
  .string()
  .max(500)
  .refine((v) => /^\/(?!\/)[A-Za-z0-9._~\-/]+$/.test(v) || /^https:\/\/[^\s]+$/.test(v), {
    message: "Must be a site path like /images/x.png or an https:// link",
  });

const ShortText = (max: number) =>
  z.string({ error: "Required" }).trim().min(1, "Required").max(max, `Keep it under ${max} characters`);
const OptionalText = (max: number) => z.string().trim().max(max, `Keep it under ${max} characters`).optional();

/* ---------- Gear ---------- */

export const GEAR_CATEGORIES = ["cameras", "lenses", "lighting", "tripods", "grip"] as const;
export const GearCategorySchema = z.enum(GEAR_CATEGORIES, { error: "Choose a category" });
export type GearCategory = z.infer<typeof GearCategorySchema>;

export const GearSchema = z.object({
  id: SlugSchema,
  name: ShortText(80),
  family: ShortText(80),
  category: GearCategorySchema,
  shortSpec: ShortText(80),
  description: ShortText(600),
  image: AssetPathSchema,
  /** Rental price per day, whole rupees, no GST. */
  pricePerDay: RupeesSchema,
  /** Price per hour for short rentals. 0 = not rented by the hour. */
  pricePerHour: RupeesSchema.default(0),
  /** Shortest hourly rental, e.g. 2 = "minimum 2 hours". */
  minHours: WholeNumber(1, 24).default(2),
  /** How many units the studio owns. A date is fully booked only when all units are out. */
  quantity: WholeNumber(1, 99),
  /** Lower comes first on the site. */
  sortOrder: WholeNumber(0, 9999),
  /** Hidden gear stays in the admin panel but is not shown on the site. */
  visible: z.boolean(),
});
export type Gear = z.infer<typeof GearSchema>;

/* ---------- Work / portfolio ---------- */

export const WorkStatSchema = z.object({
  value: ShortText(20),
  label: ShortText(60),
});
export type WorkStat = z.infer<typeof WorkStatSchema>;

export const WorkItemSchema = z.object({
  id: SlugSchema,
  categorySlug: SlugSchema,
  title: ShortText(120),
  subtitle: ShortText(120),
  videoSrc: AssetPathSchema.optional(),
  posterSrc: AssetPathSchema.optional(),
  client: OptionalText(120),
  headline: OptionalText(160),
  year: z.string().regex(/^\d{4}$/, "Use a 4-digit year").optional(),
  description: OptionalText(1000),
  stats: z.array(WorkStatSchema).max(3).optional(),
  role: OptionalText(120),
  channels: OptionalText(120),
  accent: HexColorSchema.optional(),
  link: z.url({ protocol: /^https$/ }).max(500).optional(),
  sortOrder: WholeNumber(0, 9999),
  visible: z.boolean(),
});
export type WorkItem = z.infer<typeof WorkItemSchema>;

export const WorkCategorySchema = z.object({
  slug: SlugSchema,
  title: ShortText(60),
  tagline: ShortText(200),
  sortOrder: WholeNumber(0, 9999),
});
export type WorkCategory = z.infer<typeof WorkCategorySchema>;

/* ---------- Site settings ---------- */

export const CallLineSchema = z.object({
  label: ShortText(40),
  /** How it looks on screen, e.g. "+91 98765 43210" */
  display: ShortText(30),
  /** For tel: links, e.g. "+919876543210" */
  tel: z.string().regex(/^\+\d{8,15}$/, 'Use "+" then country code and number, no spaces'),
});

/** Prices used by the Rate Calculator section (₹ per shoot day, VFX one-time). */
export const RateCardSchema = z.object({
  projectBase: z.object({
    mv: RupeesSchema,
    ep: RupeesSchema,
    commercial: RupeesSchema,
    realestate: RupeesSchema,
  }),
  crew: z.object({ minimal: RupeesSchema, standard: RupeesSchema, full: RupeesSchema }),
  camera: z.object({ fx9: RupeesSchema, red: RupeesSchema, arri: RupeesSchema }),
  vfx: RupeesSchema,
});
export type RateCard = z.infer<typeof RateCardSchema>;

export const SiteSettingsSchema = z.object({
  studioName: ShortText(60),
  callLines: z.array(CallLineSchema).min(1).max(4),
  /** Digits only, country code first, e.g. "917851806086" */
  whatsappNumber: z.string().regex(/^\d{10,15}$/, "Digits only, country code first"),
  rateCard: RateCardSchema,
});
export type SiteSettings = z.infer<typeof SiteSettingsSchema>;

/* ---------- Bookings (used from step 4 on) ---------- */

export const BOOKING_STATUSES = ["pending", "confirmed", "cancelled", "completed"] as const;
export const BookingStatusSchema = z.enum(BOOKING_STATUSES);
export type BookingStatus = z.infer<typeof BookingStatusSchema>;

/** website = sent from the cart, manual = blocked by the admin (offline booking, repair...) */
export const BookingSourceSchema = z.enum(["website", "manual"]);
export type BookingSource = z.infer<typeof BookingSourceSchema>;

/** Statuses that block the calendar. Pending requests do NOT block dates. */
export const BLOCKING_STATUSES: readonly BookingStatus[] = ["confirmed"];

/** Longest rental the website accepts in one request. */
export const MAX_RENTAL_DAYS = 60;

/** End date is inclusive: 20 Dec → 22 Dec = 3 days. */
export function rentalDays(startDate: string, endDate: string): number {
  const start = Date.parse(`${startDate}T00:00:00Z`);
  const end = Date.parse(`${endDate}T00:00:00Z`);
  return Math.round((end - start) / 86_400_000) + 1;
}

export const DateRangeSchema = z
  .object({ startDate: DateSchema, endDate: DateSchema })
  .refine((r) => r.endDate >= r.startDate, { message: "End date is before start date", path: ["endDate"] })
  .refine((r) => rentalDays(r.startDate, r.endDate) <= MAX_RENTAL_DAYS, {
    message: `A rental can be at most ${MAX_RENTAL_DAYS} days`,
    path: ["endDate"],
  });

/* ---------- Content snapshot ----------
 * Everything the public site needs, in one object. The build pulls
 * it from /api/content and writes src/generated/content.json.
 */

export const PublicWorkCategorySchema = WorkCategorySchema.extend({
  items: z.array(WorkItemSchema),
});
export type PublicWorkCategory = z.infer<typeof PublicWorkCategorySchema>;

export const ContentSnapshotSchema = z.object({
  /** Bumped when this shape changes, so an old build never reads a new shape by mistake. */
  version: z.literal(1),
  generatedAt: z.iso.datetime(),
  gear: z.array(GearSchema),
  workCategories: z.array(PublicWorkCategorySchema),
  settings: SiteSettingsSchema,
});
export type ContentSnapshot = z.infer<typeof ContentSnapshotSchema>;