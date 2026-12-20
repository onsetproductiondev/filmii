/* =============================================================
 * ORDERS (rental enquiries from the website cart)
 *
 *   GET    /api/enquiries          → all orders, newest first
 *   GET    /api/enquiries/:id      → one order
 *   PATCH  /api/enquiries/:id      → change status / notes
 *   DELETE /api/enquiries/:id      → delete (e.g. spam)
 * ============================================================= */

import { eq } from "drizzle-orm";
import { z } from "zod";
import * as schema from "../../db/schema";
import type { DB } from "../../db/content";
import { loadEnquiries } from "../../db/enquiries";
import { EnquiryStatusSchema, EnquiryUpdateSchema } from "../../shared/enquiries";
import { HttpError, json, nowIso, parseOr400, readJson } from "./http";

const IdSchema = z.coerce.number().int().positive();

async function one(db: DB, id: number) {
  const [enquiry] = await loadEnquiries(db, { id });
  if (!enquiry) throw new HttpError(404, "Order not found");
  return enquiry;
}

export async function handleOrders(db: DB, request: Request, url: URL): Promise<Response | null> {
  const path = url.pathname;
  const { method } = request;

  if (path === "/api/enquiries") {
    if (method !== "GET") throw new HttpError(405, "Method not allowed");
    const statusParam = url.searchParams.get("status");
    const status = statusParam ? parseOr400(EnquiryStatusSchema, statusParam) : undefined;
    return json({ enquiries: await loadEnquiries(db, { status }) });
  }

  const match = /^\/api\/enquiries\/([^/]+)$/.exec(path);
  if (!match) return null;
  const id = parseOr400(IdSchema, match[1]);

  if (method === "GET") return json({ enquiry: await one(db, id) });

  if (method === "PATCH") {
    const input = parseOr400(EnquiryUpdateSchema, await readJson(request));
    const updated = await db
      .update(schema.enquiries)
      .set({ status: input.status, adminNotes: input.adminNotes || null, updatedAt: nowIso })
      .where(eq(schema.enquiries.id, id))
      .returning({ id: schema.enquiries.id });
    if (updated.length === 0) throw new HttpError(404, "Order not found");
    return json({ enquiry: await one(db, id) });
  }

  if (method === "DELETE") {
    const deleted = await db.delete(schema.enquiries).where(eq(schema.enquiries.id, id)).returning({ id: schema.enquiries.id });
    if (deleted.length === 0) throw new HttpError(404, "Order not found");
    return json({ ok: true });
  }

  throw new HttpError(405, "Method not allowed");
}
