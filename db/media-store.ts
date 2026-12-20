/* =============================================================
 * MEDIA STORE — where uploaded photos are kept.
 *
 * Right now: Cloudflare KV (free, no card needed, max 25 MB per file).
 * Later:     when R2 is enabled, only this file changes; the admin
 *            panel, the API and the site keep working as they are.
 *
 * Used by both Workers:
 *   public Worker → serves GET /media/<key> to visitors
 *   admin Worker  → saves uploads and shows previews
 * ============================================================= */

/** Keys look like "gear/3f2a9c1e8b7d6a54.webp". Anything else is refused. */
export const MEDIA_KEY = /^(gear|work|site)\/[a-z0-9][a-z0-9_-]{0,80}\.(webp|png|jpg|jpeg|avif)$/;

export type MediaFolder = "gear" | "work" | "site";

export type ImageType = { contentType: "image/webp" | "image/png" | "image/jpeg"; ext: "webp" | "png" | "jpg" };

type MediaMeta = { contentType: string };

/**
 * Works out the real file type from the first bytes of the file.
 * The browser's claimed type and the file name are never trusted.
 */
export function sniffImage(bytes: Uint8Array): ImageType | null {
  const b = (i: number) => bytes[i] ?? -1;
  // RIFF....WEBP
  if (b(0) === 0x52 && b(1) === 0x49 && b(2) === 0x46 && b(3) === 0x46 && b(8) === 0x57 && b(9) === 0x45 && b(10) === 0x42 && b(11) === 0x50) {
    return { contentType: "image/webp", ext: "webp" };
  }
  // \x89PNG
  if (b(0) === 0x89 && b(1) === 0x50 && b(2) === 0x4e && b(3) === 0x47) {
    return { contentType: "image/png", ext: "png" };
  }
  // JPEG starts with FF D8 FF
  if (b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff) {
    return { contentType: "image/jpeg", ext: "jpg" };
  }
  return null;
}

/** A random, never-reused key, so files can be cached forever. */
export function newMediaKey(folder: MediaFolder, ext: string): string {
  const random = new Uint8Array(8);
  crypto.getRandomValues(random);
  const hex = Array.from(random, (n) => n.toString(16).padStart(2, "0")).join("");
  return `${folder}/${hex}.${ext}`;
}

export async function putMedia(kv: KVNamespace, key: string, bytes: ArrayBuffer, contentType: string): Promise<void> {
  if (!MEDIA_KEY.test(key)) throw new Error(`Invalid media key: ${key}`);
  await kv.put(key, bytes, { metadata: { contentType } satisfies MediaMeta });
}

export async function deleteMedia(kv: KVNamespace, key: string): Promise<void> {
  if (!MEDIA_KEY.test(key)) throw new Error(`Invalid media key: ${key}`);
  await kv.delete(key);
}

/**
 * Builds the HTTP response for GET /media/<key>.
 * Returns null when the key is invalid or the file doesn't exist.
 */
export async function serveMedia(kv: KVNamespace, key: string, extraHeaders: Record<string, string> = {}): Promise<Response | null> {
  if (!MEDIA_KEY.test(key)) return null;

  // cacheTtl keeps hot files at Cloudflare's edge so KV is read less often
  const { value, metadata } = await kv.getWithMetadata<MediaMeta>(key, { type: "arrayBuffer", cacheTtl: 86_400 });
  if (value === null) return null;

  return new Response(value, {
    status: 200,
    headers: {
      "Content-Type": metadata?.contentType ?? "application/octet-stream",
      "Content-Length": String(value.byteLength),
      // Keys are random and never reused, so the browser can keep the file forever
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      // Caller's headers last, so they can override (e.g. the admin uses private caching)
      ...extraHeaders,
    },
  });
}