/* =============================================================
 * BOOKINGS & AVAILABILITY — one source of truth for the website
 * calendar, the admin calendar and the server's overlap checks.
 *
 * Times are India local time written as "YYYY-MM-DDTHH:mm"
 * (no time zone: the studio and its customers are all in IST).
 * A reservation covers [startAt, endAt): it ends at endAt, so
 * 10:00–12:00 and 12:00–14:00 don't clash.
 *
 * A gear item with quantity 3 can have up to 3 units out at the
 * same moment. It's "fully booked" only when all units are out.
 *
 * Keep this file free of Node, browser or Cloudflare imports.
 * ============================================================= */

import { z } from "zod";
import { SlugSchema } from "./schemas";

/* ---------- Time helpers (local IST strings) ---------- */

export const LocalDateTimeSchema = z
  .string({ error: "Choose a date and time" })
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Choose a date and time")
  .refine((v) => !Number.isNaN(Date.parse(`${v}:00Z`)), "That date doesn't exist");

/** Minutes since 1970 for a local "YYYY-MM-DDTHH:mm" (only used to compare / add). */
export const toMinutes = (local: string) => Date.parse(`${local}:00Z`) / 60_000;

export const fromMinutes = (minutes: number) => new Date(minutes * 60_000).toISOString().slice(0, 16);

export const addHours = (local: string, hours: number) => fromMinutes(toMinutes(local) + hours * 60);
export const addDays = (local: string, days: number) => fromMinutes(toMinutes(local) + days * 24 * 60);

/** "2026-12-20" + n days */
export const shiftDay = (day: string, n: number) => fromMinutes(toMinutes(`${day}T00:00`) + n * 1440).slice(0, 10);

/** Current local IST time as "YYYY-MM-DDTHH:mm". */
export const nowIst = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 16);

/** Day of week, 0 = Monday … 6 = Sunday */
export const weekdayMon0 = (day: string) => (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;

export const daysInMonth = (year: number, month1: number) => new Date(Date.UTC(year, month1, 0)).getUTCDate();

/* ---------- Rental units ---------- */

export const RENTAL_UNITS = ["day", "hour"] as const;
export const RentalUnitSchema = z.enum(RENTAL_UNITS);
export type RentalUnit = z.infer<typeof RentalUnitSchema>;

/** Longest hourly rental; longer than this should be booked by the day. */
export const MAX_RENTAL_HOURS = 24;
export const MAX_RENTAL_DAYS_CART = 30;

/** How long a cart line keeps the gear out, in hours. */
export const lineHours = (unit: RentalUnit, duration: number) => (unit === "hour" ? duration : duration * 24);

/* ---------- Reservations ---------- */

export const RESERVATION_KINDS = ["rental", "maintenance", "blocked"] as const;
export const ReservationKindSchema = z.enum(RESERVATION_KINDS);
export type ReservationKind = z.infer<typeof ReservationKindSchema>;

export const RESERVATION_KIND_LABELS: Record<ReservationKind, string> = {
  rental: "Rental",
  maintenance: "Maintenance",
  blocked: "Blocked",
};

/** What visitors may see: no names, phones or notes. */
export const PublicReservationSchema = z.object({
  gearId: z.string(),
  quantity: z.number().int(),
  startAt: z.string(),
  endAt: z.string(),
});
export type PublicReservation = z.infer<typeof PublicReservationSchema>;

export const AvailabilityResponseSchema = z.object({
  from: z.string(),
  to: z.string(),
  reservations: z.array(PublicReservationSchema),
});
export type AvailabilityResponse = z.infer<typeof AvailabilityResponseSchema>;

/** Longest stretch the website can ask about in one request. */
export const MAX_AVAILABILITY_DAYS = 62;

const OptionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep it under ${max} characters`)
    .transform((v) => v || null)
    .nullable()
    .optional();

export const ReservationInputSchema = z
  .object({
    gearId: SlugSchema,
    quantity: z.number({ error: "Enter how many units" }).int("Whole units only").min(1, "At least 1").max(99),
    startAt: LocalDateTimeSchema,
    endAt: LocalDateTimeSchema,
    kind: ReservationKindSchema,
    customerName: OptionalText(80),
    customerPhone: OptionalText(20),
    note: OptionalText(500),
    enquiryId: z.number().int().positive().nullable().optional(),
  })
  .refine((r) => toMinutes(r.endAt) > toMinutes(r.startAt), { message: "End must be after the start", path: ["endAt"] })
  .refine((r) => toMinutes(r.endAt) - toMinutes(r.startAt) <= 90 * 1440, {
    message: "A booking can be at most 90 days",
    path: ["endAt"],
  });
export type ReservationInput = z.infer<typeof ReservationInputSchema>;

export const ReservationSchema = z.object({
  id: z.number().int(),
  gearId: z.string(),
  gearName: z.string(),
  quantity: z.number().int(),
  startAt: z.string(),
  endAt: z.string(),
  kind: ReservationKindSchema,
  customerName: z.string().nullable(),
  customerPhone: z.string().nullable(),
  note: z.string().nullable(),
  enquiryId: z.number().int().nullable(),
  createdAt: z.string(),
});
export type Reservation = z.infer<typeof ReservationSchema>;

export const ReservationListResponseSchema = z.object({ reservations: z.array(ReservationSchema) });
export const ReservationResponseSchema = z.object({ reservation: ReservationSchema });

/* ---------- Overlap maths ---------- */

type Span = { startAt: string; endAt: string; quantity: number };

export const overlaps = (a: { startAt: string; endAt: string }, startAt: string, endAt: string) =>
  a.startAt < endAt && a.endAt > startAt;

/**
 * Most units out at the same moment inside [startAt, endAt).
 * Sweeps through start/end points, so back-to-back hourly
 * bookings are counted correctly.
 */
export function peakUnits(spans: readonly Span[], startAt: string, endAt: string): number {
  const events: [string, number][] = [];
  for (const s of spans) {
    if (!overlaps(s, startAt, endAt)) continue;
    events.push([s.startAt < startAt ? startAt : s.startAt, s.quantity]);
    events.push([s.endAt > endAt ? endAt : s.endAt, -s.quantity]);
  }
  // Ends before starts at the same instant: 12:00 return frees the unit for a 12:00 pickup
  events.sort((a, b) => (a[0] === b[0] ? a[1] - b[1] : a[0] < b[0] ? -1 : 1));
  let now = 0;
  let peak = 0;
  for (const [, delta] of events) {
    now += delta;
    peak = Math.max(peak, now);
  }
  return peak;
}

export type DayState = "free" | "partial" | "full";

/** The studio's day starts here (earliest pickup time). */
export const OPEN_FROM = "06:00";

export type DayInfo = {
  state: DayState;
  /** Booked time ranges that touch this day, clipped to the day, e.g. "10:00–14:00" */
  ranges: { from: string; to: string; quantity: number }[];
  /** Fewest units free at any moment of the day */
  minFree: number;
};

/** How one gear item looks on one calendar day. */
export function dayInfo(spans: readonly Span[], totalUnits: number, day: string): DayInfo {
  const start = `${day}T00:00`;
  const end = `${shiftDay(day, 1)}T00:00`;
  const touching = spans.filter((s) => overlaps(s, start, end));
  const peak = peakUnits(touching, start, end);
  const ranges = touching
    .map((s) => ({
      from: s.startAt <= start ? "00:00" : s.startAt.slice(11),
      to: s.endAt >= end ? "24:00" : s.endAt.slice(11),
      quantity: s.quantity,
    }))
    .sort((a, b) => a.from.localeCompare(b.from));

  const minFree = Math.max(0, totalUnits - peak);
  // Full: every unit is out for the whole working day (6 AM – midnight), so
  // nothing can be rented that day, not even for an hour
  const allDayPeak = peakAllDay(touching, `${day}T${OPEN_FROM}`, end);
  const state: DayState = touching.length === 0 ? "free" : allDayPeak >= totalUnits ? "full" : "partial";
  return { state, ranges, minFree };
}

/** Units that are out for the entire day (lowest point of the day). */
function peakAllDay(spans: readonly Span[], start: string, end: string): number {
  // Check usage at every boundary inside the day; the lowest value is what's out all day
  const points = new Set<string>([start]);
  for (const s of spans) {
    if (s.startAt > start && s.startAt < end) points.add(s.startAt);
    if (s.endAt > start && s.endAt < end) points.add(s.endAt);
  }
  let lowest = Number.POSITIVE_INFINITY;
  for (const p of points) {
    const used = spans.filter((s) => s.startAt <= p && s.endAt > p).reduce((sum, s) => sum + s.quantity, 0);
    lowest = Math.min(lowest, used);
  }
  return lowest === Number.POSITIVE_INFINITY ? 0 : lowest;
}

/** "14:00" → "2 PM", "09:30" → "9:30 AM", "24:00" → "midnight" */
export function timeLabel(hhmm: string): string {
  if (hhmm === "24:00") return "midnight";
  const [h = 0, m = 0] = hhmm.split(":").map(Number);
  const hour = h % 24;
  const suffix = hour < 12 ? "AM" : "PM";
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return m === 0 ? `${h12} ${suffix}` : `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

/** Pickup / booking times offered in dropdowns: every 30 minutes, 6 AM – 11:30 PM. */
export const TIME_SLOTS: string[] = Array.from({ length: 36 }, (_, i) => {
  const minutes = 6 * 60 + i * 30;
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
});
