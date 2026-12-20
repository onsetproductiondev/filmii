/* =============================================================
 * Talks to the admin Worker. Every reply is checked against the
 * shared schemas (shared/admin-api.ts), so the panel never works
 * with data of the wrong shape.
 * ============================================================= */

import type { z } from "zod";
import {
  ApiErrorSchema,
  GearListResponseSchema,
  GearResponseSchema,
  LoginRequestSchema,
  MeResponseSchema,
  OkResponseSchema,
  UploadResponseSchema,
  type GearCreate,
  type GearUpdate,
  type LoginRequest,
} from "../../shared/admin-api";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly fields?: Record<string, string>,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function call<T>(schema: z.ZodType<T>, path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    // "manual": an unexpected redirect (e.g. a login page in front) is caught below
    res = await fetch(path, { credentials: "same-origin", redirect: "manual", ...init });
  } catch {
    throw new ApiError(0, "Can't reach the server. Check your internet and try again.");
  }

  if (res.type === "opaqueredirect") {
    throw new ApiError(401, "Your login has expired. Please log in again.");
  }

  const isJson = (res.headers.get("Content-Type") ?? "").includes("application/json");
  const data: unknown = isJson ? await res.json().catch(() => null) : null;

  if (!res.ok) {
    const parsed = ApiErrorSchema.safeParse(data);
    throw new ApiError(
      res.status,
      parsed.success ? parsed.data.error : `Request failed (${res.status})`,
      parsed.success ? parsed.data.fields : undefined,
    );
  }

  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    console.error("Unexpected reply from", path, parsed.error);
    throw new ApiError(res.status, "The server sent an unexpected reply. Reload the page.");
  }
  return parsed.data;
}

function jsonBody(method: "POST" | "PUT", body: unknown): RequestInit {
  return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

const gearPath = (id: string) => `/api/gear/${encodeURIComponent(id)}`;

export const api = {
  login: (input: LoginRequest) => call(OkResponseSchema, "/api/login", jsonBody("POST", LoginRequestSchema.parse(input))),
  logout: () => call(OkResponseSchema, "/api/logout", { method: "POST" }),
  me: () => call(MeResponseSchema, "/api/me"),

  listGear: async () => (await call(GearListResponseSchema, "/api/gear")).gear,
  createGear: async (gear: GearCreate) => (await call(GearResponseSchema, "/api/gear", jsonBody("POST", gear))).gear,
  updateGear: async (id: string, gear: GearUpdate) =>
    (await call(GearResponseSchema, gearPath(id), jsonBody("PUT", gear))).gear,
  deleteGear: (id: string) => call(OkResponseSchema, gearPath(id), { method: "DELETE" }),

  uploadImage: (blob: Blob, fileName: string) => {
    const form = new FormData();
    form.append("file", blob, fileName);
    return call(UploadResponseSchema, "/api/uploads/image", { method: "POST", body: form });
  },
};