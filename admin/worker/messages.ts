/* =============================================================
 * INBOX (messages from the website's contact + equipment forms)
 *
 *   GET    /api/messages          → all messages, newest first (?status=new)
 *   PATCH  /api/messages/:id      → change status / private notes
 *   DELETE /api/messages/:id      → delete (e.g. spam)
 * ============================================================= */

import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import * as schema from "../../db/schema";
import type { DB } from "../../db/content";
import { MessageSchema, MessageStatusSchema, MessageUpdateSchema, type Message } from "../../shared/messages";
import { HttpError, json, nowIso, parseOr400, readJson } from "./http";

const IdSchema = z.coerce.number().int().positive();

const toMessage = (row: schema.MessageRow): Message => MessageSchema.parse(row);

async function one(db: DB, id: number): Promise<Message> {
  const row = await db.select().from(schema.messages).where(eq(schema.messages.id, id)).get();
  if (!row) throw new HttpError(404, "Message not found");
  return toMessage(row);
}

export async function handleMessages(db: DB, request: Request, url: URL): Promise<Response | null> {
  const path = url.pathname;
  const { method } = request;

  if (path === "/api/messages") {
    if (method !== "GET") throw new HttpError(405, "Method not allowed");
    const statusParam = url.searchParams.get("status");
    const status = statusParam ? parseOr400(MessageStatusSchema, statusParam) : undefined;
    const rows = await db
      .select()
      .from(schema.messages)
      .where(status ? eq(schema.messages.status, status) : undefined)
      .orderBy(desc(schema.messages.createdAt), desc(schema.messages.id))
      .limit(1000);
    return json({ messages: rows.map(toMessage) });
  }

  const match = /^\/api\/messages\/([^/]+)$/.exec(path);
  if (!match) return null;
  const id = parseOr400(IdSchema, match[1]);

  if (method === "GET") return json({ message: await one(db, id) });

  if (method === "PATCH") {
    const input = parseOr400(MessageUpdateSchema, await readJson(request));
    const updated = await db
      .update(schema.messages)
      .set({ status: input.status, adminNotes: input.adminNotes || null, updatedAt: nowIso })
      .where(eq(schema.messages.id, id))
      .returning({ id: schema.messages.id });
    if (updated.length === 0) throw new HttpError(404, "Message not found");
    return json({ message: await one(db, id) });
  }

  if (method === "DELETE") {
    const deleted = await db.delete(schema.messages).where(eq(schema.messages.id, id)).returning({ id: schema.messages.id });
    if (deleted.length === 0) throw new HttpError(404, "Message not found");
    return json({ ok: true });
  }

  throw new HttpError(405, "Method not allowed");
}
