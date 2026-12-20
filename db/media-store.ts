/* =============================================================
 * MEDIA STORE — where uploaded photos and videos are kept.
 *
 * Right now: Cloudflare KV (free, no card needed, max 25 MB per file).
 * Later:     when R2 is enabled, only this file changes; the admin
 *            panel, the API and the site keep working as they are.
 *
 * Used by both Workers:
 *   public Worker → serves GET /media/<key> to visitors
 *   admin Worker  → saves uploads and shows previews
 * ============================================================= */

/** Keys look like "gear/3f2a9c1e8b7d6a54.webp" or "video/9b1c….mp4". Anything else is refused. */
export const MEDIA_KEY = /^(gear|work|site|video)\/[a-z0-9][a-z0-9_-]{0,80}\.(webp|png|jpg|jpeg|avif|mp4|webm)$/;

export type MediaFolder = "gear" | "work" | "site" | "video";

export type ImageType = { contentType: "image/webp" | "image/png" | "image/jpeg"; ext: "webp" | "png" | "jpg" };
export type VideoType = { contentType: "video/mp4" | "video/webm"; ext: "mp4" | "webm" };

/** KV's hard limit for one value is 25 MiB. */
export const KV_MAX_BYTES = 25 * 1024 * 1024;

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

/** MP4 / MOV-style files have "ftyp" at byte 4; WebM starts with the EBML magic number. */
export function sniffVideo(bytes: Uint8Array): VideoType | null {
  const b = (i: number) => bytes[i] ?? -1;
  if (b(4) === 0x66 && b(5) === 0x74 && b(6) === 0x79 && b(7) === 0x70) {
    return { contentType: "video/mp4", ext: "mp4" };
  }
  if (b(0) === 0x1a && b(1) === 0x45 && b(2) === 0xdf && b(3) === 0xa3) {
    return { contentType: "video/webm", ext: "webm" };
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
  if (bytes.byteLength > KV_MAX_BYTES) throw new Error("File is larger than 25 MB");
  await kv.put(key, bytes, { metadata: { contentType } satisfies MediaMeta });
}

export async function deleteMedia(kv: KVNamespace, key: string): Promise<void> {
  if (!MEDIA_KEY.test(key)) throw new Error(`Invalid media key: ${key}`);
  await kv.delete(key);
}

/**
 * Reads a "Range: bytes=start-end" header.
 * Returns null when there's no (usable) range, "invalid" when it can't be satisfied.
 */
function parseRange(header: string | null, size: number): { start: number; end: number } | "invalid" | null {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match) return null; // multiple ranges etc.: just send the whole file
  const [, startText = "", endText = ""] = match;
  if (startText === "" && endText === "") return null;

  let start: number;
  let end: number;
  if (startText === "") {
    // "bytes=-500" → last 500 bytes
    const suffix = Number(endText);
    if (suffix === 0) return "invalid";
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(startText);
    end = endText === "" ? size - 1 : Math.min(Number(endText), size - 1);
  }
  if (start >= size || start > end) return "invalid";
  return { start, end };
}

/**
 * Builds the HTTP response for GET /media/<key>.
 * Supports Range requests, so videos can be seeked (Safari needs this).
 * Returns null when the key is invalid or the file doesn't exist.
 */
export async function serveMedia(
  kv: KVNamespace,
  key: string,
  extraHeaders: Record<string, string> = {},
  request?: Request,
): Promise<Response | null> {
  if (!MEDIA_KEY.test(key)) return null;

  // cacheTtl keeps hot files at Cloudflare's edge so KV is read less often
  const { value, metadata } = await kv.getWithMetadata<MediaMeta>(key, { type: "arrayBuffer", cacheTtl: 86_400 });
  if (value === null) return null;

  const size = value.byteLength;
  const headers: Record<string, string> = {
    "Content-Type": metadata?.contentType ?? "application/octet-stream",
    "Accept-Ranges": "bytes",
    // Keys are random and never reused, so the browser can keep the file forever
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
    // Caller's headers last, so they can override (e.g. the admin uses private caching)
    ...extraHeaders,
  };

  const range = parseRange(request?.headers.get("Range") ?? null, size);
  if (range === "invalid") {
    return new Response(null, { status: 416, headers: { ...headers, "Content-Range": `bytes */${size}` } });
  }
  if (range) {
    const body = value.slice(range.start, range.end + 1);
    return new Response(request?.method === "HEAD" ? null : body, {
      status: 206,
      headers: {
        ...headers,
        "Content-Range": `bytes ${range.start}-${range.end}/${size}`,
        "Content-Length": String(body.byteLength),
      },
    });
  }

  return new Response(request?.method === "HEAD" ? null : value, {
    status: 200,
    headers: { ...headers, "Content-Length": String(size) },
  });
}
