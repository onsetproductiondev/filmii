/* =============================================================
 * ADMIN API CONTRACT — request and response shapes shared by the
 * admin Worker (admin/worker) and the admin panel (admin/ui).
 *
 * The Worker validates every request body with these schemas, and
 * the panel validates every response, so both sides always agree.
 * ============================================================= */

import { z } from "zod";
import { AssetPathSchema, GearSchema, RateCardSchema, WorkCategorySchema, WorkItemSchema } from "./schemas";

/** Creating gear: every field, including the id (used in URLs and bookings). */
export const GearCreateSchema = GearSchema;
export type GearCreate = z.infer<typeof GearCreateSchema>;

/** Updating gear: the id can't change, because bookings point to it. */
export const GearUpdateSchema = GearSchema.omit({ id: true });
export type GearUpdate = z.infer<typeof GearUpdateSchema>;

export const LoginRequestSchema = z.object({
  email: z.string({ error: "Enter your email" }).trim().min(3, "Enter your email").max(200),
  password: z.string({ error: "Enter your password" }).min(1, "Enter your password").max(200),
});
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const MeResponseSchema = z.object({
  email: z.string(),
  studioName: z.string(),
  /** Used to show pictures that ship with the site, e.g. /images/gear/sony-fx3.png */
  publicSiteUrl: z.string(),
});
export type MeResponse = z.infer<typeof MeResponseSchema>;

export const GearListResponseSchema = z.object({ gear: z.array(GearSchema) });
export const GearResponseSchema = z.object({ gear: GearSchema });
export const OkResponseSchema = z.object({ ok: z.literal(true) });

export const UploadResponseSchema = z.object({
  path: AssetPathSchema,
  bytes: z.number().int().nonnegative(),
});
export type UploadResponse = z.infer<typeof UploadResponseSchema>;

/* ---------- Uploaded files (videos page) ---------- */

export const MediaKindSchema = z.enum(["image", "video"]);
export type MediaKind = z.infer<typeof MediaKindSchema>;

export const MediaItemSchema = z.object({
  key: z.string(),
  /** Use this on the website, e.g. "/media/video/9b1c….mp4" */
  path: z.string(),
  kind: MediaKindSchema,
  contentType: z.string(),
  bytes: z.number().int().nonnegative(),
  name: z.string().nullable(),
  createdAt: z.string(),
});
export type MediaItem = z.infer<typeof MediaItemSchema>;

export const MediaListResponseSchema = z.object({ items: z.array(MediaItemSchema) });
export const MediaItemResponseSchema = z.object({ item: MediaItemSchema });

/* ---------- Work cards (projects on the /work pages) ---------- */

/** Adding or editing a card. The id is made by the server and never changes. */
export const WorkInputSchema = WorkItemSchema.omit({ id: true });
export type WorkInput = z.infer<typeof WorkInputSchema>;

export const WorkListResponseSchema = z.object({
  categories: z.array(WorkCategorySchema),
  items: z.array(WorkItemSchema),
});
export type WorkList = z.infer<typeof WorkListResponseSchema>;
export const WorkItemResponseSchema = z.object({ item: WorkItemSchema });

/* ---------- Rates ---------- */

export const RateCardResponseSchema = z.object({ rateCard: RateCardSchema });

/** Every error from the admin API has this shape. `fields` maps a form field to its message. */
export const ApiErrorSchema = z.object({
  error: z.string(),
  fields: z.record(z.string(), z.string()).optional(),
});
export type ApiErrorBody = z.infer<typeof ApiErrorSchema>;

/** Largest photo the admin can upload (after the panel shrinks it). */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
/** Longest side of an uploaded photo, in pixels. */
export const MAX_IMAGE_SIDE = 1600;
/** Largest video: Cloudflare KV stores at most 25 MiB per file. */
export const MAX_VIDEO_BYTES = 25 * 1024 * 1024;
