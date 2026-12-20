/* =============================================================
 * RENTAL ENQUIRIES (orders from the website cart) + ANALYTICS
 *
 * Shared by:
 *   - the public site     → sends a cart enquiry and visit events
 *   - the public Worker   → validates them before saving
 *   - the admin Worker    → lists orders and builds the dashboard
 *   - the admin panel     → shows orders and analytics
 *
 * Keep this file free of Node, browser or Cloudflare imports.
 * ============================================================= */

import { z } from "zod";
import { GEAR_CATEGORIES, SlugSchema } from "./schemas";
import { LocalDateTimeSchema, MAX_RENTAL_DAYS_CART, MAX_RENTAL_HOURS, RentalUnitSchema } from "./bookings";

/* ---------- Order status ---------- */

export const ENQUIRY_STATUSES = ["new", "contacted", "confirmed", "completed", "cancelled"] as const;
export const EnquiryStatusSchema = z.enum(ENQUIRY_STATUSES, { error: "Choose a status" });
export type EnquiryStatus = z.infer<typeof EnquiryStatusSchema>;

export const ENQUIRY_STATUS_LABELS: Record<EnquiryStatus, string> = {
  new: "New",
  contacted: "Contacted",
  confirmed: "Confirmed",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const CONTACT_METHODS = ["call", "whatsapp"] as const;
export const ContactMethodSchema = z.enum(CONTACT_METHODS);
export type ContactMethod = z.infer<typeof ContactMethodSchema>;

/** Same limits as the cart on the website. */
export const ENQUIRY_MAX_QTY = 10;
export const ENQUIRY_MAX_DAYS = MAX_RENTAL_DAYS_CART;
export const ENQUIRY_MAX_LINES = 40;

/* ---------- What the website sends ---------- */

const Text = (min: number, max: number, label: string) =>
  z
    .string({ error: `Enter your ${label}` })
    .trim()
    .min(min, `Enter your ${label}`)
    .max(max, `Keep your ${label} under ${max} characters`);

/**
 * One cart line: how many units, and for how long.
 *   unit "day"  → duration = days  (1–30)
 *   unit "hour" → duration = hours (gear's minimum – 24)
 * Older site versions sent { days } only; that still works.
 */
export const EnquiryLineSchema = z.preprocess(
  (raw) => {
    if (raw && typeof raw === "object" && !("duration" in raw) && "days" in raw) {
      const { days, ...rest } = raw as Record<string, unknown>;
      return { ...rest, unit: "day", duration: days };
    }
    return raw;
  },
  z
    .object({
      gearId: SlugSchema,
      quantity: z.number().int().min(1).max(ENQUIRY_MAX_QTY),
      unit: RentalUnitSchema.default("day"),
      duration: z.number().int().min(1),
      /** This item's pickup, India time "YYYY-MM-DDTHH:mm" */
      startAt: LocalDateTimeSchema.optional(),
    })
    .refine((l) => l.duration <= (l.unit === "hour" ? MAX_RENTAL_HOURS : ENQUIRY_MAX_DAYS), {
      message: "That rental is too long",
      path: ["duration"],
    }),
);
export type EnquiryLine = z.infer<typeof EnquiryLineSchema>;

export const EnquiryRequestSchema = z.object({
  name: Text(2, 80, "name"),
  email: z.email("Enter a valid email").max(200),
  city: Text(2, 80, "city"),
  /** Optional, digits / spaces / + only */
  phone: z
    .string()
    .trim()
    .max(20)
    .regex(/^\+?[0-9 ]{7,20}$/, "Enter a valid phone number")
    .optional(),
  method: ContactMethodSchema,
  /** Earliest pickup (older site versions sent one time for the whole cart) */
  startAt: LocalDateTimeSchema.optional(),
  items: z.array(EnquiryLineSchema).min(1, "The cart is empty").max(ENQUIRY_MAX_LINES),
  /** Spam trap: a hidden field real visitors never fill in. */
  company: z.string().max(200).optional(),
});
export type EnquiryRequest = z.infer<typeof EnquiryRequestSchema>;

export const EnquiryCreatedSchema = z.object({ ok: z.literal(true), id: z.number().int() });

/* ---------- Visit tracking ---------- */

export const TrackEventSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("view") }),
  z.object({ kind: z.literal("cart_add"), gearId: SlugSchema }),
]);
export type TrackEvent = z.infer<typeof TrackEventSchema>;

/** Names of the daily counters in the daily_stats table. */
export const STAT_METRICS = ["view", "visitor", "cart_add"] as const;
export type StatMetric = (typeof STAT_METRICS)[number];

/* ---------- What the admin panel reads ---------- */

export const EnquiryItemSchema = z.object({
  gearId: z.string(),
  gearName: z.string(),
  category: z.enum(GEAR_CATEGORIES),
  quantity: z.number().int(),
  unit: RentalUnitSchema,
  /** Days or hours, depending on unit */
  duration: z.number().int(),
  /** Price per day or per hour, depending on unit */
  rate: z.number().int(),
  /** This item's pickup "YYYY-MM-DDTHH:mm" (null: use the order's) */
  startAt: z.string().nullable(),
  lineTotal: z.number().int(),
});
export type EnquiryItem = z.infer<typeof EnquiryItemSchema>;

export const EnquirySchema = z.object({
  id: z.number().int(),
  status: EnquiryStatusSchema,
  customerName: z.string(),
  customerEmail: z.string(),
  customerCity: z.string(),
  customerPhone: z.string().nullable(),
  contactMethod: ContactMethodSchema,
  /** Earliest requested pickup, "YYYY-MM-DDTHH:mm" (null for older orders) */
  startAt: z.string().nullable(),
  /** True once the order's gear has been added to the calendar */
  onCalendar: z.boolean(),
  itemCount: z.number().int(),
  quotedTotal: z.number().int(),
  /** True when some gear had no price, so the total is only partial. */
  hasUnpricedItems: z.boolean(),
  adminNotes: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  items: z.array(EnquiryItemSchema),
});
export type Enquiry = z.infer<typeof EnquirySchema>;

export const EnquiryListResponseSchema = z.object({ enquiries: z.array(EnquirySchema) });
export const EnquiryResponseSchema = z.object({ enquiry: EnquirySchema });

export const EnquiryUpdateSchema = z.object({
  status: EnquiryStatusSchema,
  adminNotes: z.string().trim().max(2000, "Keep notes under 2000 characters").nullable(),
});
export type EnquiryUpdate = z.infer<typeof EnquiryUpdateSchema>;

/* ---------- Dashboard ---------- */

export const DayPointSchema = z.object({
  day: z.string(), // "YYYY-MM-DD", India time
  views: z.number().int(),
  visitors: z.number().int(),
  cartAdds: z.number().int(),
  enquiries: z.number().int(),
  value: z.number().int(),
});
export type DayPoint = z.infer<typeof DayPointSchema>;

export const DashboardSchema = z.object({
  rangeDays: z.number().int(),
  gear: z.object({
    items: z.number().int(),
    visible: z.number().int(),
    units: z.number().int(),
    unpriced: z.number().int(),
    byCategory: z.array(z.object({ category: z.enum(GEAR_CATEGORIES), items: z.number().int(), units: z.number().int() })),
  }),
  orders: z.object({
    total: z.number().int(),
    open: z.number().int(), // new + contacted
    inRange: z.number().int(),
    /** Sum of every order's quoted total (cancelled left out) */
    totalValue: z.number().int(),
    rangeValue: z.number().int(),
    confirmedValue: z.number().int(),
    byStatus: z.array(z.object({ status: EnquiryStatusSchema, count: z.number().int() })),
  }),
  traffic: z.object({
    views: z.number().int(),
    visitors: z.number().int(),
    cartAdds: z.number().int(),
    /** Price × times added to a cart, at today's prices */
    cartValue: z.number().int(),
  }),
  series: z.array(DayPointSchema),
  topGear: z.array(
    z.object({
      gearId: z.string(),
      name: z.string(),
      category: z.enum(GEAR_CATEGORIES),
      cartAdds: z.number().int(),
      ordered: z.number().int(), // units requested in orders
    }),
  ),
  recentOrders: z.array(EnquirySchema),
});
export type Dashboard = z.infer<typeof DashboardSchema>;

/** "YYYY-MM-DD" in India time (UTC+5:30), so days roll over at midnight IST. */
export function indiaDay(ms: number = Date.now()): string {
  return new Date(ms + 330 * 60_000).toISOString().slice(0, 10);
}
