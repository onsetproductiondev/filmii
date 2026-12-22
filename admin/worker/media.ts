/* =============================================================
 * UPLOADS (photos + videos, stored in Cloudflare KV for now)
 *
 *   POST   /api/uploads/image     → gear photo, or a work cover with ?folder=work (field "file")
 *   POST   /api/uploads/video     → video, max 25 MB (KV's limit)
 *   GET    /api/media?kind=video  → uploaded files, newest first
 *   DELETE /api/media/<key>       → delete a file (refused while in use)
 * ============================================================= */

import { desc, eq, or } from "drizzle-orm";
import * as schema from "../../db/schema";
import type { DB } from "../../db/content";
import { deleteMedia, MEDIA_KEY, newMediaKey, putMedia, sniffImage, sniffVideo } from "../../db/media-store";
import { MAX_IMAGE_BYTES, MAX_VIDEO_BYTES, MediaKindSchema, type MediaItem } from "../../shared/admin-api";
import { HttpError, json, parseOr400 } from "./http";

const mb = (bytes: number) => `${Math.round(bytes / (1024 * 1024))} MB`;

async function readUpload(request: Request, maxBytes: number): Promise<{ file: File; bytes: ArrayBuffer; title: string | null }> {
  const length = Number(request.headers.get("Content-Length") ?? "0");
  if (length > maxBytes + 64 * 1024) throw new HttpError(413, `File is too large (max ${mb(maxBytes)})`);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    throw new HttpError(400, "Expected a file upload");
  }
  const file = form.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "No file in the upload");
  if (file.size === 0) throw new HttpError(400, "The file is empty");
  if (file.size > maxBytes) throw new HttpError(413, `File is too large (max ${mb(maxBytes)})`);

  const titleField = form.get("title");
  const title = typeof titleField === "string" && titleField.trim() ? titleField.trim().slice(0, 120) : null;
  return { file, bytes: await file.arrayBuffer(), title };
}

function toItem(row: typeof schema.media.$inferSelect): MediaItem {
  return {
    key: row.key,
    path: `/media/${row.key}`,
    kind: row.kind,
    contentType: row.contentType,
    bytes: row.bytes,
    name: row.originalName,
    createdAt: row.createdAt,
  };
}

export async function uploadImage(db: DB, kv: KVNamespace, request: Request, url: URL): Promise<Response> {
  const { file, bytes } = await readUpload(request, MAX_IMAGE_BYTES);
  // Trust the file's own bytes, not its name or the browser's label
  const type = sniffImage(new Uint8Array(bytes, 0, Math.min(16, bytes.byteLength)));
  if (!type) throw new HttpError(415, "Only WebP, PNG or JPEG photos are allowed");

  const key = newMediaKey(url.searchParams.get("folder") === "work" ? "work" : "gear", type.ext);
  await putMedia(kv, key, bytes, type.contentType);
  await db.insert(schema.media).values({
    key,
    kind: "image",
    contentType: type.contentType,
    bytes: bytes.byteLength,
    originalName: file.name.slice(0, 200) || null,
  });

  return json({ path: `/media/${key}`, bytes: bytes.byteLength }, 201);
}

export async function uploadVideo(db: DB, kv: KVNamespace, request: Request): Promise<Response> {
  const { file, bytes, title } = await readUpload(request, MAX_VIDEO_BYTES);
  const type = sniffVideo(new Uint8Array(bytes, 0, Math.min(16, bytes.byteLength)));
  if (!type) throw new HttpError(415, "Only MP4 or WebM videos are allowed");

  const key = newMediaKey("video", type.ext);
  await putMedia(kv, key, bytes, type.contentType);
  const [row] = await db
    .insert(schema.media)
    .values({
      key,
      kind: "video",
      contentType: type.contentType,
      bytes: bytes.byteLength,
      originalName: title ?? (file.name.slice(0, 200) || null),
    })
    .returning();
  if (!row) throw new Error("Insert returned nothing");
  return json({ item: toItem(row) }, 201);
}

export async function listMedia(db: DB, url: URL): Promise<Response> {
  const kind = parseOr400(MediaKindSchema, url.searchParams.get("kind") ?? "video");
  const rows = await db.select().from(schema.media).where(eq(schema.media.kind, kind)).orderBy(desc(schema.media.createdAt));
  return json({ items: rows.map(toItem) });
}

export async function deleteMediaFile(db: DB, kv: KVNamespace, key: string): Promise<Response> {
  if (!MEDIA_KEY.test(key)) throw new HttpError(400, "Invalid file");
  const path = `/media/${key}`;

  // Don't break the website: refuse while gear or a work item still uses it
  const [usedByGear, usedByWork] = await db.batch([
    db.select({ name: schema.gear.name }).from(schema.gear).where(eq(schema.gear.image, path)).limit(1),
    db
      .select({ title: schema.workItems.title })
      .from(schema.workItems)
      .where(or(eq(schema.workItems.videoSrc, path), eq(schema.workItems.posterSrc, path)))
      .limit(1),
  ]);
  if (usedByGear[0]) throw new HttpError(409, `"${usedByGear[0].name}" still uses this file. Change its photo first.`);
  if (usedByWork[0]) throw new HttpError(409, `"${usedByWork[0].title}" still uses this file. Change that work card first.`);

  await deleteMedia(kv, key);
  await db.delete(schema.media).where(eq(schema.media.key, key));
  return json({ ok: true });
}
