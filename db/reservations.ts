/* =============================================================
 * Reads reservations (the availability calendar) and checks that
 * a new booking fits: never more units out at once than the
 * studio owns. Used by both Workers.
 * ============================================================= */

import { and, asc, eq, gt, lt, ne } from "drizzle-orm";
import * as schema from "./schema";
import type { DB } from "./content";
import { peakUnits, ReservationSchema, type PublicReservation, type Reservation } from "../shared/bookings";

/** Reservations that touch [from, to), for the public calendar (no personal details). */
export async function loadPublicReservations(db: DB, from: string, to: string): Promise<PublicReservation[]> {
  return db
    .select({
      gearId: schema.reservations.gearId,
      quantity: schema.reservations.quantity,
      startAt: schema.reservations.startAt,
      endAt: schema.reservations.endAt,
    })
    .from(schema.reservations)
    .innerJoin(schema.gear, eq(schema.gear.id, schema.reservations.gearId))
    .where(and(lt(schema.reservations.startAt, to), gt(schema.reservations.endAt, from), eq(schema.gear.visible, true)))
    .orderBy(asc(schema.reservations.startAt));
}

/** Full reservations (with names and notes) for the admin panel. */
export async function loadReservations(
  db: DB,
  options: { from?: string; to?: string; gearId?: string; id?: number; enquiryId?: number },
): Promise<Reservation[]> {
  const r = schema.reservations;
  const conditions = [
    options.from ? gt(r.endAt, options.from) : undefined,
    options.to ? lt(r.startAt, options.to) : undefined,
    options.gearId ? eq(r.gearId, options.gearId) : undefined,
    options.id !== undefined ? eq(r.id, options.id) : undefined,
    options.enquiryId !== undefined ? eq(r.enquiryId, options.enquiryId) : undefined,
  ].filter((c) => c !== undefined);

  const rows = await db
    .select({ row: r, gearName: schema.gear.name })
    .from(r)
    .innerJoin(schema.gear, eq(schema.gear.id, r.gearId))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(asc(r.startAt), asc(r.id))
    .limit(2000);

  return rows.map(({ row, gearName }) =>
    ReservationSchema.parse({
      id: row.id,
      gearId: row.gearId,
      gearName,
      quantity: row.quantity,
      startAt: row.startAt,
      endAt: row.endAt,
      kind: row.kind,
      customerName: row.customerName,
      customerPhone: row.customerPhone,
      note: row.note,
      enquiryId: row.enquiryId,
      createdAt: row.createdAt,
    }),
  );
}

export type CapacityResult =
  | { ok: true }
  | { ok: false; reason: "unknown-gear" }
  | { ok: false; reason: "full"; owned: number; alreadyOut: number; gearName: string };

/**
 * Can `quantity` more units of this gear go out from startAt to endAt?
 * `ignoreId` leaves out the reservation being edited.
 */
export async function checkCapacity(
  db: DB,
  gearId: string,
  startAt: string,
  endAt: string,
  quantity: number,
  ignoreId?: number,
): Promise<CapacityResult> {
  const gearRow = await db
    .select({ name: schema.gear.name, quantity: schema.gear.quantity })
    .from(schema.gear)
    .where(eq(schema.gear.id, gearId))
    .get();
  if (!gearRow) return { ok: false, reason: "unknown-gear" };

  const r = schema.reservations;
  const conditions = [eq(r.gearId, gearId), lt(r.startAt, endAt), gt(r.endAt, startAt)];
  if (ignoreId !== undefined) conditions.push(ne(r.id, ignoreId));
  const existing = await db.select({ startAt: r.startAt, endAt: r.endAt, quantity: r.quantity }).from(r).where(and(...conditions));

  const alreadyOut = peakUnits(existing, startAt, endAt);
  if (alreadyOut + quantity > gearRow.quantity) {
    return { ok: false, reason: "full", owned: gearRow.quantity, alreadyOut, gearName: gearRow.name };
  }
  return { ok: true };
}
