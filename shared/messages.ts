/* =============================================================
 * WEBSITE ENQUIRIES (Inbox) — messages from the website forms:
 *   project   → "Let's make something worth watching" contact form
 *   equipment → "Request equipment" popup in the Equipment section
 *
 * (Cart rentals are separate: see shared/enquiries.ts → Orders.)
 *
 * Shared by the website, the public Worker (validates + saves),
 * the admin Worker and the admin panel's Inbox page.
 * ============================================================= */

import { z } from "zod";
/**
 * How the visitor sent it:
 *   form     → the main "Start a project" / "Send request" button
 *   call     → the phone icon (saved, then the dialer opens)
 *   whatsapp → the WhatsApp icon (saved, then WhatsApp opens)
 */
export const MESSAGE_METHODS = ["form", "call", "whatsapp"] as const;
export const MessageMethodSchema = z.enum(MESSAGE_METHODS);
export type MessageMethod = z.infer<typeof MessageMethodSchema>;

export const MESSAGE_SOURCES = ["project", "equipment"] as const;
export const MessageSourceSchema = z.enum(MESSAGE_SOURCES);
export type MessageSource = z.infer<typeof MessageSourceSchema>;

export const MESSAGE_SOURCE_LABELS: Record<MessageSource, string> = {
  project: "Project enquiry",
  equipment: "Equipment request",
};

export const MESSAGE_STATUSES = ["new", "replied", "closed"] as const;
export const MessageStatusSchema = z.enum(MESSAGE_STATUSES, { error: "Choose a status" });
export type MessageStatus = z.infer<typeof MessageStatusSchema>;

export const MESSAGE_STATUS_LABELS: Record<MessageStatus, string> = {
  new: "New",
  replied: "Replied",
  closed: "Closed",
};

/** Project types offered in the contact form */
export const PROJECT_TYPES = [
  "Music Video",
  "EP Visualizer",
  "Equipment Rental",
  "Full On-Set Crewing",
  "Commercial",
] as const;

const Text = (min: number, max: number, label: string) =>
  z
    .string({ error: `Enter your ${label}` })
    .trim()
    .min(min, `Enter your ${label}`)
    .max(max, `Keep your ${label} under ${max} characters`);

const Optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep it under ${max} characters`)
    .optional()
    .transform((v) => v || undefined);

/* ---------- What the website sends ---------- */

export const MessageRequestSchema = z
  .object({
    source: MessageSourceSchema,
    name: Text(2, 80, "name"),
    email: z.email("Enter a valid email").max(200),
    phone: z
      .string()
      .trim()
      .max(20)
      .regex(/^\+?[0-9 ()-]{7,20}$/, "Enter a valid phone number")
      .optional()
      .or(z.literal("").transform(() => undefined)),
    projectType: z.enum(PROJECT_TYPES).optional(),
    gear: Optional(300),
    dates: Optional(120),
    details: Optional(3000),
    method: MessageMethodSchema,
    /** Spam trap: a hidden field real visitors never fill in */
    company: z.string().max(200).optional(),
  })
  .refine((m) => m.source !== "equipment" || !!m.phone, { message: "Enter your phone number", path: ["phone"] });
export type MessageRequest = z.input<typeof MessageRequestSchema>;

/* ---------- What the admin panel reads ---------- */

export const MessageSchema = z.object({
  id: z.number().int(),
  source: MessageSourceSchema,
  status: MessageStatusSchema,
  name: z.string(),
  email: z.string(),
  phone: z.string().nullable(),
  projectType: z.string().nullable(),
  gear: z.string().nullable(),
  dates: z.string().nullable(),
  details: z.string().nullable(),
  contactMethod: MessageMethodSchema,
  adminNotes: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Message = z.infer<typeof MessageSchema>;

export const MessageListResponseSchema = z.object({ messages: z.array(MessageSchema) });
export const MessageResponseSchema = z.object({ message: MessageSchema });

export const MessageUpdateSchema = z.object({
  status: MessageStatusSchema,
  adminNotes: z.string().trim().max(2000, "Keep notes under 2000 characters").nullable(),
});
export type MessageUpdate = z.infer<typeof MessageUpdateSchema>;
