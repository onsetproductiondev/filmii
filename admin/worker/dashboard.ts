/* =============================================================
 * DASHBOARD — GET /api/dashboard?days=30
 *
 * Gear totals, order totals (₹), and visits / cart adds per day,
 * all in one reply. Days are counted in India time.
 * ============================================================= */

import { gte, ne, sql } from "drizzle-orm";
import { z } from "zod";
import * as schema from "../../db/schema";
import type { DB } from "../../db/content";
import { loadEnquiries } from "../../db/enquiries";
import { GEAR_CATEGORIES } from "../../shared/schemas";
import { DashboardSchema, ENQUIRY_STATUSES, indiaDay, type Dashboard, type DayPoint } from "../../shared/enquiries";
import { json, parseOr400 } from "./http";

const RangeSchema = z.coerce.number().int().refine((n) => [7, 30, 90].includes(n), "Use 7, 30 or 90 days");

function dayList(count: number): string[] {
  const today = Date.now();
  return Array.from({ length: count }, (_, i) => indiaDay(today - (count - 1 - i) * 86_400_000));
}

export async function handleDashboard(db: DB, url: URL): Promise<Response> {
  const rangeDays = parseOr400(RangeSchema, url.searchParams.get("days") ?? "30");
  const days = dayList(rangeDays);
  const firstDay = days[0]!;

  const [gearRows, orderRows, statRows, orderedRows] = await db.batch([
    db.select().from(schema.gear),
    db
      .select({
        status: schema.enquiries.status,
        quotedTotal: schema.enquiries.quotedTotal,
        createdAt: schema.enquiries.createdAt,
      })
      .from(schema.enquiries),
    db.select().from(schema.dailyStats).where(gte(schema.dailyStats.day, firstDay)),
    // Units requested per gear in orders that weren't cancelled
    db
      .select({
        gearId: schema.enquiryItems.gearId,
        units: sql<number>`sum(${schema.enquiryItems.quantity})`.mapWith(Number),
      })
      .from(schema.enquiryItems)
      .innerJoin(schema.enquiries, sql`${schema.enquiries.id} = ${schema.enquiryItems.enquiryId}`)
      .where(ne(schema.enquiries.status, "cancelled"))
      .groupBy(schema.enquiryItems.gearId),
  ]);

  /* ---- Gear ---- */
  const gear = {
    items: gearRows.length,
    visible: gearRows.filter((g) => g.visible).length,
    units: gearRows.reduce((s, g) => s + g.quantity, 0),
    unpriced: gearRows.filter((g) => g.pricePerDay === 0).length,
    byCategory: GEAR_CATEGORIES.map((category) => {
      const list = gearRows.filter((g) => g.category === category);
      return { category, items: list.length, units: list.reduce((s, g) => s + g.quantity, 0) };
    }),
  };

  /* ---- Orders ---- */
  const live = orderRows.filter((o) => o.status !== "cancelled");
  const withDay = live.map((o) => ({ ...o, day: indiaDay(Date.parse(o.createdAt)) }));
  const inRange = withDay.filter((o) => o.day >= firstDay);
  const orders = {
    total: orderRows.length,
    open: orderRows.filter((o) => o.status === "new" || o.status === "contacted").length,
    inRange: inRange.length,
    totalValue: live.reduce((s, o) => s + o.quotedTotal, 0),
    rangeValue: inRange.reduce((s, o) => s + o.quotedTotal, 0),
    confirmedValue: orderRows
      .filter((o) => o.status === "confirmed" || o.status === "completed")
      .reduce((s, o) => s + o.quotedTotal, 0),
    byStatus: ENQUIRY_STATUSES.map((status) => ({ status, count: orderRows.filter((o) => o.status === status).length })),
  };

  /* ---- Traffic per day ---- */
  const priceById = new Map(gearRows.map((g) => [g.id, g.pricePerDay]));
  const series: DayPoint[] = days.map((day) => {
    const stats = statRows.filter((r) => r.day === day);
    const count = (metric: string) => stats.filter((r) => r.metric === metric).reduce((s, r) => s + r.count, 0);
    const dayOrders = inRange.filter((o) => o.day === day);
    return {
      day,
      views: count("view"),
      visitors: count("visitor"),
      cartAdds: count("cart_add"),
      enquiries: dayOrders.length,
      value: dayOrders.reduce((s, o) => s + o.quotedTotal, 0),
    };
  });

  const cartAddRows = statRows.filter((r) => r.metric === "cart_add");
  const traffic = {
    views: series.reduce((s, d) => s + d.views, 0),
    visitors: series.reduce((s, d) => s + d.visitors, 0),
    cartAdds: series.reduce((s, d) => s + d.cartAdds, 0),
    cartValue: cartAddRows.reduce((s, r) => s + r.count * (priceById.get(r.gearId) ?? 0), 0),
  };

  /* ---- Most wanted gear ---- */
  const orderedById = new Map(orderedRows.map((r) => [r.gearId, r.units]));
  const topGear = gearRows
    .map((g) => ({
      gearId: g.id,
      name: g.name,
      category: g.category,
      cartAdds: cartAddRows.filter((r) => r.gearId === g.id).reduce((s, r) => s + r.count, 0),
      ordered: orderedById.get(g.id) ?? 0,
    }))
    .filter((g) => g.cartAdds > 0 || g.ordered > 0)
    .sort((a, b) => b.ordered - a.ordered || b.cartAdds - a.cartAdds)
    .slice(0, 6);

  const recentOrders = await loadEnquiries(db, { limit: 6 });

  const body: Dashboard = DashboardSchema.parse({ rangeDays, gear, orders, traffic, series, topGear, recentOrders });
  return json(body);
}
