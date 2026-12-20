/* =============================================================
 * "PLAN YOUR PRODUCTION" RATES (the website's rate calculator)
 *
 *   GET /api/rates → the current rate card
 *   PUT /api/rates → save a new rate card
 *
 * The rates live inside the site settings row (key = "site").
 * ============================================================= */

import { eq } from "drizzle-orm";
import * as schema from "../../db/schema";
import type { DB } from "../../db/content";
import { RateCardSchema, SiteSettingsSchema, type SiteSettings } from "../../shared/schemas";
import { HttpError, json, nowIso, parseOr400, readJson } from "./http";

async function loadSettings(db: DB): Promise<SiteSettings> {
  const row = await db.select().from(schema.settings).where(eq(schema.settings.key, "site")).get();
  if (!row) throw new HttpError(500, "Site settings are missing. Run the database seed first.");
  const parsed = SiteSettingsSchema.safeParse(row.value);
  if (!parsed.success) throw new HttpError(500, "Site settings in the database are invalid.");
  return parsed.data;
}

export async function handleRates(db: DB, request: Request): Promise<Response> {
  if (request.method === "GET") return json({ rateCard: (await loadSettings(db)).rateCard });

  if (request.method === "PUT") {
    const rateCard = parseOr400(RateCardSchema, await readJson(request));
    const settings = await loadSettings(db);
    const next = SiteSettingsSchema.parse({ ...settings, rateCard });
    await db.update(schema.settings).set({ value: next, updatedAt: nowIso }).where(eq(schema.settings.key, "site"));
    return json({ rateCard: next.rateCard });
  }

  throw new HttpError(405, "Method not allowed");
}
