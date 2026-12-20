/* =============================================================
 * Small helpers shared by every admin API route:
 * errors, JSON replies, body parsing and the same-origin check.
 * ============================================================= */

import { sql } from "drizzle-orm";
import type { z } from "zod";

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly fields?: Record<string, string>,
  ) {
    super(message);
  }
}

const API_HEADERS: Record<string, string> = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

export function json(body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...API_HEADERS, ...extra } });
}

/** Turns Zod issues into { fieldName: message } for the form. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_";
    fields[key] ??= issue.message;
  }
  return fields;
}

export function parseOr400<T>(schemaToUse: z.ZodType<T>, data: unknown): T {
  const result = schemaToUse.safeParse(data);
  if (!result.success) throw new HttpError(400, "Please fix the highlighted fields", fieldErrors(result.error));
  return result.data;
}

/** Reads a JSON body, max 64 KB. */
export async function readJson(request: Request): Promise<unknown> {
  if (!(request.headers.get("Content-Type") ?? "").startsWith("application/json")) {
    throw new HttpError(415, "Expected JSON");
  }
  const text = await request.text();
  if (text.length > 64 * 1024) throw new HttpError(413, "Request is too large");
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, "Invalid JSON");
  }
}

/**
 * Blocks cross-site requests: a page on another site can't make the
 * logged-in browser send changes here. Browsers always send Origin
 * on POST/PUT/PATCH/DELETE, and it must be this admin site.
 */
export function assertSameOrigin(request: Request, url: URL): void {
  const origin = request.headers.get("Origin");
  if (origin !== url.origin) throw new HttpError(403, "Blocked: request did not come from the admin panel");
}

/** D1 reports constraint problems in the error message. */
export function dbErrorKind(err: unknown): "unique" | "foreign-key" | "check" | null {
  const text = String(err instanceof Error ? `${err.message} ${String(err.cause ?? "")}` : err);
  if (text.includes("UNIQUE constraint failed") || text.includes("PRIMARY KEY")) return "unique";
  if (text.includes("FOREIGN KEY constraint failed")) return "foreign-key";
  if (text.includes("CHECK constraint failed")) return "check";
  return null;
}

export const nowIso = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;
