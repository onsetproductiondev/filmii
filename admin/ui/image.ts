/* =============================================================
 * Shrinks a photo in the browser before upload:
 *   - longest side at most 1600 px
 *   - saved as WebP (keeps transparent backgrounds), PNG fallback
 * A 6 MB phone photo usually becomes 150–400 KB, so the free 1 GB
 * of storage holds thousands of photos.
 * ============================================================= */

import { MAX_IMAGE_BYTES, MAX_IMAGE_SIDE } from "../../shared/admin-api";

export async function prepareImage(file: File): Promise<{ blob: Blob; name: string }> {
  if (!file.type.startsWith("image/")) throw new Error("Please choose a photo (PNG, JPG or WebP).");

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("This photo format can't be read here. Use PNG, JPG or WebP.");
  }

  const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Couldn't process this photo.");
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const toBlob = (type: string, quality?: number) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

  let blob = await toBlob("image/webp", 0.85);
  let ext = "webp";
  if (!blob || blob.type !== "image/webp") {
    // Older Safari can't make WebP
    blob = await toBlob("image/png");
    ext = "png";
  }
  if (!blob) throw new Error("Couldn't process this photo.");
  if (blob.size > MAX_IMAGE_BYTES) throw new Error("This photo is still over 5 MB after shrinking. Try a smaller one.");

  const base =
    file.name
      .replace(/\.[^.]+$/, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) || "photo";
  return { blob, name: `${base}.${ext}` };
}

/**
 * Where to load a picture from in the admin panel:
 *   /media/...   → uploaded photo, served by the admin Worker
 *   /images/...  → photo that ships with the public site
 */
export function assetUrl(path: string, publicSiteUrl: string): string {
  if (path.startsWith("/media/")) return path;
  if (path.startsWith("/")) return `${publicSiteUrl.replace(/\/+$/, "")}${path}`;
  return path;
}

export function formatRupees(amount: number): string {
  return `₹${amount.toLocaleString("en-IN")}`;
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}