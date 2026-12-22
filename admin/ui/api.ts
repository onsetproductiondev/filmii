/* =============================================================
 * Talks to the admin Worker. Every reply is checked against the
 * shared schemas (shared/admin-api.ts, shared/enquiries.ts), so
 * the panel never works with data of the wrong shape.
 * ============================================================= */

import type { z } from "zod";
import {
  ApiErrorSchema,
  GearListResponseSchema,
  GearResponseSchema,
  LoginRequestSchema,
  MediaItemResponseSchema,
  MediaListResponseSchema,
  MeResponseSchema,
  OkResponseSchema,
  RateCardResponseSchema,
  UploadResponseSchema,
  WorkItemResponseSchema,
  WorkListResponseSchema,
  type GearCreate,
  type GearUpdate,
  type LoginRequest,
  type MediaItem,
  type WorkInput,
} from "../../shared/admin-api";
import {
  DashboardSchema,
  EnquiryListResponseSchema,
  EnquiryResponseSchema,
  type EnquiryStatus,
  type EnquiryUpdate,
} from "../../shared/enquiries";
import type { RateCard } from "../../shared/schemas";
import {
  MessageListResponseSchema,
  MessageResponseSchema,
  type MessageStatus,
  type MessageUpdate,
} from "../../shared/messages";
import {
  ReservationListResponseSchema,
  ReservationResponseSchema,
  type ReservationInput,
} from "../../shared/bookings";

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

function parseReply<T>(schema: z.ZodType<T>, status: number, ok: boolean, data: unknown, path: string): T {
  if (!ok) {
    const parsed = ApiErrorSchema.safeParse(data);
    throw new ApiError(
      status,
      parsed.success ? parsed.data.error : `Request failed (${status})`,
      parsed.success ? parsed.data.fields : undefined,
    );
  }
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    console.error("Unexpected reply from", path, parsed.error);
    throw new ApiError(status, "The server sent an unexpected reply. Reload the page.");
  }
  return parsed.data;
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
  return parseReply(schema, res.status, res.ok, data, path);
}

function jsonBody(method: "POST" | "PUT" | "PATCH", body: unknown): RequestInit {
  return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

/** Upload with a progress callback (fetch can't report upload progress). */
function uploadWithProgress<T>(schema: z.ZodType<T>, path: string, form: FormData, onProgress?: (fraction: number) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", path);
    xhr.withCredentials = true;
    xhr.responseType = "json";
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(e.loaded / e.total);
    };
    xhr.onerror = () => reject(new ApiError(0, "Upload failed. Check your internet and try again."));
    xhr.onload = () => {
      try {
        resolve(parseReply(schema, xhr.status, xhr.status >= 200 && xhr.status < 300, xhr.response as unknown, path));
      } catch (err) {
        reject(err);
      }
    };
    xhr.send(form);
  });
}

const gearPath = (id: string) => `/api/gear/${encodeURIComponent(id)}`;

export const api = {
  login: (input: LoginRequest) => call(OkResponseSchema, "/api/login", jsonBody("POST", LoginRequestSchema.parse(input))),
  logout: () => call(OkResponseSchema, "/api/logout", { method: "POST" }),
  me: () => call(MeResponseSchema, "/api/me"),

  dashboard: (days: number) => call(DashboardSchema, `/api/dashboard?days=${days}`),

  /* Gear */
  listGear: async () => (await call(GearListResponseSchema, "/api/gear")).gear,
  createGear: async (gear: GearCreate) => (await call(GearResponseSchema, "/api/gear", jsonBody("POST", gear))).gear,
  updateGear: async (id: string, gear: GearUpdate) =>
    (await call(GearResponseSchema, gearPath(id), jsonBody("PUT", gear))).gear,
  deleteGear: (id: string) => call(OkResponseSchema, gearPath(id), { method: "DELETE" }),

  /* Orders */
  listEnquiries: async (status?: EnquiryStatus) =>
    (await call(EnquiryListResponseSchema, `/api/enquiries${status ? `?status=${status}` : ""}`)).enquiries,
  updateEnquiry: async (id: number, update: EnquiryUpdate) =>
    (await call(EnquiryResponseSchema, `/api/enquiries/${id}`, jsonBody("PATCH", update))).enquiry,
  deleteEnquiry: (id: number) => call(OkResponseSchema, `/api/enquiries/${id}`, { method: "DELETE" }),

  /** Put an order's gear on the calendar (marks it confirmed) */
  orderToCalendar: async (id: number) =>
    (await call(EnquiryResponseSchema, `/api/enquiries/${id}/calendar`, { method: "POST" })).enquiry,

  /* Inbox (website form messages) */
  listMessages: async (status?: MessageStatus) =>
    (await call(MessageListResponseSchema, `/api/messages${status ? `?status=${status}` : ""}`)).messages,
  updateMessage: async (id: number, update: MessageUpdate) =>
    (await call(MessageResponseSchema, `/api/messages/${id}`, jsonBody("PATCH", update))).message,
  deleteMessage: (id: number) => call(OkResponseSchema, `/api/messages/${id}`, { method: "DELETE" }),

  /* Calendar */
  listReservations: async (range: { from?: string; to?: string; gearId?: string }) => {
    const q = new URLSearchParams();
    if (range.from) q.set("from", range.from);
    if (range.to) q.set("to", range.to);
    if (range.gearId) q.set("gearId", range.gearId);
    return (await call(ReservationListResponseSchema, `/api/reservations?${q}`)).reservations;
  },
  createReservation: async (input: ReservationInput) =>
    (await call(ReservationResponseSchema, "/api/reservations", jsonBody("POST", input))).reservation,
  updateReservation: async (id: number, input: ReservationInput) =>
    (await call(ReservationResponseSchema, `/api/reservations/${id}`, jsonBody("PUT", input))).reservation,
  deleteReservation: (id: number) => call(OkResponseSchema, `/api/reservations/${id}`, { method: "DELETE" }),

  /* Rates */
  getRates: async () => (await call(RateCardResponseSchema, "/api/rates")).rateCard,
  saveRates: async (rateCard: RateCard) => (await call(RateCardResponseSchema, "/api/rates", jsonBody("PUT", rateCard))).rateCard,

  /* Work cards */
  listWork: () => call(WorkListResponseSchema, "/api/work"),
  createWork: async (input: WorkInput) => (await call(WorkItemResponseSchema, "/api/work", jsonBody("POST", input))).item,
  updateWork: async (id: string, input: WorkInput) =>
    (await call(WorkItemResponseSchema, `/api/work/${encodeURIComponent(id)}`, jsonBody("PUT", input))).item,
  deleteWork: (id: string) => call(OkResponseSchema, `/api/work/${encodeURIComponent(id)}`, { method: "DELETE" }),

  /* Uploads */
  uploadImage: (blob: Blob, fileName: string, folder: "gear" | "work" = "gear") => {
    const form = new FormData();
    form.append("file", blob, fileName);
    return call(UploadResponseSchema, `/api/uploads/image?folder=${folder}`, { method: "POST", body: form });
  },
  uploadVideo: async (file: File, title: string, onProgress?: (fraction: number) => void): Promise<MediaItem> => {
    const form = new FormData();
    form.append("file", file, file.name);
    if (title.trim()) form.append("title", title.trim());
    return (await uploadWithProgress(MediaItemResponseSchema, "/api/uploads/video", form, onProgress)).item;
  },
  listVideos: async () => (await call(MediaListResponseSchema, "/api/media?kind=video")).items,
  deleteMedia: (key: string) => call(OkResponseSchema, `/api/media/${encodeURIComponent(key)}`, { method: "DELETE" }),
};
