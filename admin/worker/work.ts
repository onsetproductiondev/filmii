/* =============================================================
 * WORK CARDS (the projects on the website's /work pages)
 *
 *   GET    /api/work      → categories + all cards (hidden ones too)
 *   POST   /api/work      → add a card (the id is made here)
 *   PUT    /api/work/:id  → edit a card
 *   DELETE /api/work/:id  → delete a card (its video stays in the library)
 * ============================================================= */

import { asc, eq } from "drizzle-orm";
import * as schema from "../../db/schema";
import { workItemFromRow, type DB } from "../../db/content";
import { SlugSchema, type WorkItem } from "../../shared/schemas";
import { WorkInputSchema, type WorkInput } from "../../shared/admin-api";
import { dbErrorKind, HttpError, json, nowIso, parseOr400, readJson } from "./http";

/** Every column is written, so clearing a field in the form really clears it. */
function workValues(w: WorkInput) {
  return {
    categorySlug: w.categorySlug,
    title: w.title,
    subtitle: w.subtitle,
    videoSrc: w.videoSrc ?? null,
    posterSrc: w.posterSrc ?? null,
    client: w.client || null,
    headline: w.headline || null,
    year: w.year ?? null,
    description: w.description || null,
    stats: w.stats ?? null,
    role: w.role || null,
    channels: w.channels || null,
    accent: w.accent ?? null,
    link: w.link ?? null,
    sortOrder: w.sortOrder,
    visible: w.visible,
  };
}

/** "Midnight Drive" → "midnight-drive-3f2a9c" (random end: never clashes, works for any language) */
function newWorkId(title: string): string {
  const base = title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 48)
    .replace(/^-+|-+$/g, "");
  const random = crypto.getRandomValues(new Uint8Array(3));
  const end = Array.from(random, (n) => n.toString(16).padStart(2, "0")).join("");
  return `${base || "work"}-${end}`;
}

async function getItem(db: DB, id: string): Promise<WorkItem> {
  const row = await db.select().from(schema.workItems).where(eq(schema.workItems.id, id)).get();
  if (!row) throw new HttpError(404, "Work card not found");
  return workItemFromRow(row);
}

async function listWork(db: DB): Promise<Response> {
  const [categories, items] = await db.batch([
    db.select().from(schema.workCategories).orderBy(asc(schema.workCategories.sortOrder)),
    db.select().from(schema.workItems).orderBy(asc(schema.workItems.sortOrder), asc(schema.workItems.id)),
  ]);
  return json({
    categories: categories.map((c) => ({ slug: c.slug, title: c.title, tagline: c.tagline, sortOrder: c.sortOrder })),
    items: items.map(workItemFromRow),
  });
}

const badCategory = () => new HttpError(400, "Choose a category", { categorySlug: "This category doesn't exist" });

async function createItem(db: DB, body: unknown): Promise<Response> {
  const input = parseOr400(WorkInputSchema, body);
  const id = newWorkId(input.title);
  try {
    await db.insert(schema.workItems).values({ id, ...workValues(input) });
  } catch (err) {
    if (dbErrorKind(err) === "foreign-key") throw badCategory();
    throw err;
  }
  return json({ item: await getItem(db, id) }, 201);
}

async function updateItem(db: DB, id: string, body: unknown): Promise<Response> {
  const input = parseOr400(WorkInputSchema, body);
  try {
    const result = await db
      .update(schema.workItems)
      .set({ ...workValues(input), updatedAt: nowIso })
      .where(eq(schema.workItems.id, id))
      .returning({ id: schema.workItems.id });
    if (result.length === 0) throw new HttpError(404, "Work card not found");
  } catch (err) {
    if (dbErrorKind(err) === "foreign-key") throw badCategory();
    throw err;
  }
  return json({ item: await getItem(db, id) });
}

async function deleteItem(db: DB, id: string): Promise<Response> {
  const result = await db.delete(schema.workItems).where(eq(schema.workItems.id, id)).returning({ id: schema.workItems.id });
  if (result.length === 0) throw new HttpError(404, "Work card not found");
  return json({ ok: true });
}

/** Returns null when the request isn't for /api/work. */
export async function handleWork(db: DB, request: Request, url: URL): Promise<Response | null> {
  const { method } = request;

  if (url.pathname === "/api/work") {
    if (method === "GET") return listWork(db);
    if (method === "POST") return createItem(db, await readJson(request));
    throw new HttpError(405, "Method not allowed");
  }

  const match = /^\/api\/work\/([a-z0-9-]+)$/.exec(url.pathname);
  if (!match) return null;
  const id = parseOr400(SlugSchema, match[1] ?? "");
  if (method === "PUT") return updateItem(db, id, await readJson(request));
  if (method === "DELETE") return deleteItem(db, id);
  throw new HttpError(405, "Method not allowed");
}
