/* =============================================================
 * Reads rental enquiries (orders) with their gear lines and maps
 * them to the shared Enquiry type. Used by the admin Worker.
 * ============================================================= */

import { desc, eq, inArray } from "drizzle-orm";
import * as schema from "./schema";
import type { DB } from "./content";
import { EnquirySchema, type Enquiry, type EnquiryStatus } from "../shared/enquiries";

export async function loadEnquiries(db: DB, options: { limit?: number; id?: number; status?: EnquiryStatus } = {}): Promise<Enquiry[]> {
  const base = db.select().from(schema.enquiries);
  const filtered =
    options.id !== undefined
      ? base.where(eq(schema.enquiries.id, options.id))
      : options.status
        ? base.where(eq(schema.enquiries.status, options.status))
        : base;
  const rows = await filtered.orderBy(desc(schema.enquiries.createdAt), desc(schema.enquiries.id)).limit(options.limit ?? 500);
  if (rows.length === 0) return [];

  const ids = rows.map((r) => r.id);
  const items: schema.EnquiryItemRow[] = [];
  const onCalendar = new Set<number>();
  // D1 allows ~100 bound values per query, so read the lines in chunks
  for (let i = 0; i < ids.length; i += 90) {
    const chunk = ids.slice(i, i + 90);
    const [lines, linked] = await db.batch([
      db.select().from(schema.enquiryItems).where(inArray(schema.enquiryItems.enquiryId, chunk)),
      db
        .selectDistinct({ enquiryId: schema.reservations.enquiryId })
        .from(schema.reservations)
        .where(inArray(schema.reservations.enquiryId, chunk)),
    ]);
    items.push(...lines);
    for (const l of linked) if (l.enquiryId !== null) onCalendar.add(l.enquiryId);
  }

  return rows.map((row) => {
    const lines = items
      .filter((it) => it.enquiryId === row.id)
      .sort((a, b) => a.category.localeCompare(b.category) || a.gearName.localeCompare(b.gearName))
      .map((it) => ({
        gearId: it.gearId,
        gearName: it.gearName,
        category: it.category,
        quantity: it.quantity,
        unit: it.unit,
        duration: it.days,
        rate: it.pricePerDay,
        startAt: it.startAt,
        lineTotal: it.pricePerDay * it.quantity * it.days,
      }));
    return EnquirySchema.parse({
      id: row.id,
      status: row.status,
      customerName: row.customerName,
      customerEmail: row.customerEmail,
      customerCity: row.customerCity,
      customerPhone: row.customerPhone,
      contactMethod: row.contactMethod,
      startAt: row.startAt,
      onCalendar: onCalendar.has(row.id),
      itemCount: row.itemCount,
      quotedTotal: row.quotedTotal,
      hasUnpricedItems: lines.some((l) => l.rate === 0),
      adminNotes: row.adminNotes,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      items: lines,
    });
  });
}
