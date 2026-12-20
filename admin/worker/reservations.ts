/* =============================================================
 * CALENDAR (reservations)
 *
 *   GET    /api/reservations?from=…&to=…&gearId=…  → bookings in a range
 *   POST   /api/reservations                       → add a booking / block
 *   PUT    /api/reservations/:id                   → edit it
 *   DELETE /api/reservations/:id                   → remove it
 *   POST   /api/enquiries/:id/calendar             → put an order's gear on the
 *                                                    calendar and mark it confirmed
 *
 * Every write checks that no more units are out at once than the
 * studio owns, so the website never shows gear as free by mistake.
 * ============================================================= */

import { eq } from "drizzle-orm";
import { z } from "zod";
import * as schema from "../../db/schema";
import type { DB } from "../../db/content";
import { checkCapacity, loadReservations } from "../../db/reservations";
import { loadEnquiries } from "../../db/enquiries";
import { LocalDateTimeSchema, addHours, lineHours, ReservationInputSchema, timeLabel, type ReservationInput } from "../../shared/bookings";
import { SlugSchema } from "../../shared/schemas";
import { HttpError, json, nowIso, parseOr400, readJson } from "./http";

const IdSchema = z.coerce.number().int().positive();
const RangeSchema = z.object({
  from: LocalDateTimeSchema.optional(),
  to: LocalDateTimeSchema.optional(),
  gearId: SlugSchema.optional(),
});

const when = (local: string) => `${local.slice(8, 10)}/${local.slice(5, 7)} ${timeLabel(local.slice(11))}`;

async function assertFits(db: DB, input: ReservationInput, ignoreId?: number) {
  const result = await checkCapacity(db, input.gearId, input.startAt, input.endAt, input.quantity, ignoreId);
  if (result.ok) return;
  if (result.reason === "unknown-gear") throw new HttpError(400, "That equipment doesn't exist", { gearId: "Choose equipment" });
  const free = Math.max(0, result.owned - result.alreadyOut);
  throw new HttpError(
    409,
    free === 0
      ? `${result.gearName} is already fully booked between ${when(input.startAt)} and ${when(input.endAt)}.`
      : `Only ${free} of ${result.owned} ${result.gearName} free between ${when(input.startAt)} and ${when(input.endAt)}.`,
    { quantity: free === 0 ? "Already booked at this time" : `Only ${free} free at this time` },
  );
}

function values(input: ReservationInput) {
  return {
    gearId: input.gearId,
    quantity: input.quantity,
    startAt: input.startAt,
    endAt: input.endAt,
    kind: input.kind,
    customerName: input.customerName ?? null,
    customerPhone: input.customerPhone ?? null,
    note: input.note ?? null,
    enquiryId: input.enquiryId ?? null,
  };
}

async function one(db: DB, id: number) {
  const [reservation] = await loadReservations(db, { id });
  if (!reservation) throw new HttpError(404, "Booking not found");
  return reservation;
}

/** POST /api/enquiries/:id/calendar */
async function orderToCalendar(db: DB, enquiryId: number): Promise<Response> {
  const [order] = await loadEnquiries(db, { id: enquiryId });
  if (!order) throw new HttpError(404, "Order not found");
  if (order.onCalendar) throw new HttpError(409, "This order is already on the calendar.");
  if (order.items.some((i) => !(i.startAt ?? order.startAt))) {
    throw new HttpError(400, "This order has no pickup time. Add the booking from the Calendar page instead.");
  }
  if (order.items.length === 0) throw new HttpError(400, "This order has no equipment.");

  const inputs: ReservationInput[] = order.items.map((item) => {
    // Each item's own pickup; older orders have one pickup for everything
    const startAt = (item.startAt ?? order.startAt)!;
    return {
      gearId: item.gearId,
      quantity: item.quantity,
      startAt,
      endAt: addHours(startAt, lineHours(item.unit, item.duration)),
      kind: "rental",
      customerName: order.customerName.slice(0, 80),
      customerPhone: order.customerPhone,
      note: `Order #${order.id}`,
      enquiryId: order.id,
    };
  });

  // Check every line first, so it's all-or-nothing
  for (const input of inputs) await assertFits(db, input);

  await db.batch([
    db.insert(schema.reservations).values(inputs.map(values)),
    db.update(schema.enquiries).set({ status: "confirmed", updatedAt: nowIso }).where(eq(schema.enquiries.id, order.id)),
  ]);
  const [updated] = await loadEnquiries(db, { id: order.id });
  return json({ enquiry: updated });
}

export async function handleReservations(db: DB, request: Request, url: URL): Promise<Response | null> {
  const path = url.pathname;
  const { method } = request;

  const orderMatch = /^\/api\/enquiries\/([^/]+)\/calendar$/.exec(path);
  if (orderMatch) {
    if (method !== "POST") throw new HttpError(405, "Method not allowed");
    return orderToCalendar(db, parseOr400(IdSchema, orderMatch[1]));
  }

  if (path === "/api/reservations") {
    if (method === "GET") {
      const range = parseOr400(RangeSchema, {
        from: url.searchParams.get("from") ?? undefined,
        to: url.searchParams.get("to") ?? undefined,
        gearId: url.searchParams.get("gearId") ?? undefined,
      });
      return json({ reservations: await loadReservations(db, range) });
    }
    if (method === "POST") {
      const input = parseOr400(ReservationInputSchema, await readJson(request));
      await assertFits(db, input);
      const [created] = await db.insert(schema.reservations).values(values(input)).returning({ id: schema.reservations.id });
      if (!created) throw new Error("Insert returned no id");
      return json({ reservation: await one(db, created.id) }, 201);
    }
    throw new HttpError(405, "Method not allowed");
  }

  const match = /^\/api\/reservations\/([^/]+)$/.exec(path);
  if (!match) return null;
  const id = parseOr400(IdSchema, match[1]);

  if (method === "PUT") {
    const input = parseOr400(ReservationInputSchema, await readJson(request));
    await one(db, id);
    await assertFits(db, input, id);
    await db
      .update(schema.reservations)
      .set({ ...values(input), updatedAt: nowIso })
      .where(eq(schema.reservations.id, id));
    return json({ reservation: await one(db, id) });
  }

  if (method === "DELETE") {
    const deleted = await db.delete(schema.reservations).where(eq(schema.reservations.id, id)).returning({ id: schema.reservations.id });
    if (deleted.length === 0) throw new HttpError(404, "Booking not found");
    return json({ ok: true });
  }

  throw new HttpError(405, "Method not allowed");
}
