/* =============================================================
 * Reads the database and builds the content snapshot the public
 * site needs. Used by the public Worker (GET /api/content) and,
 * later, by the admin Worker (preview before publishing).
 *
 * Every row is mapped to the shared types and validated with Zod,
 * so a bad row is reported with its id instead of breaking the site.
 * ============================================================= */

import { asc, eq } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import * as schema from "./schema";
import {
  ContentSnapshotSchema,
  GearSchema,
  SiteSettingsSchema,
  WorkCategorySchema,
  WorkItemSchema,
  type ContentSnapshot,
  type Gear,
  type WorkItem,
} from "../shared/schemas";

export type DB = DrizzleD1Database<typeof schema>;

/** Turns SQL NULL into undefined so optional fields match the Zod types. */
function opt<T>(value: T | null): T | undefined {
  return value === null ? undefined : value;
}

export function gearFromRow(row: schema.GearRow): Gear {
  return GearSchema.parse({
    id: row.id,
    name: row.name,
    family: row.family,
    category: row.category,
    shortSpec: row.shortSpec,
    description: row.description,
    image: row.image,
    pricePerDay: row.pricePerDay,
    pricePerHour: row.pricePerHour,
    minHours: row.minHours,
    quantity: row.quantity,
    sortOrder: row.sortOrder,
    visible: row.visible,
  });
}

export function workItemFromRow(row: schema.WorkItemRow): WorkItem {
  return WorkItemSchema.parse({
    id: row.id,
    categorySlug: row.categorySlug,
    title: row.title,
    subtitle: row.subtitle,
    videoSrc: opt(row.videoSrc),
    posterSrc: opt(row.posterSrc),
    client: opt(row.client),
    headline: opt(row.headline),
    year: opt(row.year),
    description: opt(row.description),
    stats: opt(row.stats),
    role: opt(row.role),
    channels: opt(row.channels),
    accent: opt(row.accent),
    link: opt(row.link),
    sortOrder: row.sortOrder,
    visible: row.visible,
  });
}

/** Thrown when the database holds a row that fails validation. */
export class ContentError extends Error {
  constructor(where: string, cause: unknown) {
    super(`Invalid data in ${where}: ${cause instanceof Error ? cause.message : String(cause)}`);
    this.name = "ContentError";
  }
}

function mapRows<R, T>(rows: R[], where: (row: R) => string, map: (row: R) => T): T[] {
  return rows.map((row) => {
    try {
      return map(row);
    } catch (err) {
      throw new ContentError(where(row), err);
    }
  });
}

/**
 * Everything the public site shows. Only visible gear and visible
 * work items are included.
 */
export async function loadContentSnapshot(db: DB): Promise<ContentSnapshot> {
  // One round trip to D1 for all four queries
  const [gearRows, categoryRows, itemRows, settingsRows] = await db.batch([
    db.select().from(schema.gear).where(eq(schema.gear.visible, true)).orderBy(asc(schema.gear.sortOrder), asc(schema.gear.name)),
    db.select().from(schema.workCategories).orderBy(asc(schema.workCategories.sortOrder)),
    db
      .select()
      .from(schema.workItems)
      .where(eq(schema.workItems.visible, true))
      .orderBy(asc(schema.workItems.sortOrder), asc(schema.workItems.id)),
    db.select().from(schema.settings).where(eq(schema.settings.key, "site")).limit(1),
  ]);

  const gear = mapRows(gearRows, (r) => `gear "${r.id}"`, gearFromRow);
  const items = mapRows(itemRows, (r) => `work item "${r.id}"`, workItemFromRow);

  const workCategories = mapRows(
    categoryRows,
    (r) => `work category "${r.slug}"`,
    (r) => ({
      ...WorkCategorySchema.parse({ slug: r.slug, title: r.title, tagline: r.tagline, sortOrder: r.sortOrder }),
      items: items.filter((i) => i.categorySlug === r.slug),
    }),
  );

  const settingsRow = settingsRows[0];
  if (!settingsRow) throw new ContentError("settings", "the 'site' row is missing (did you run the seed?)");
  const settingsParsed = SiteSettingsSchema.safeParse(settingsRow.value);
  if (!settingsParsed.success) throw new ContentError("settings", settingsParsed.error);

  return ContentSnapshotSchema.parse({
    version: 1,
    generatedAt: new Date().toISOString(),
    gear,
    workCategories,
    settings: settingsParsed.data,
  });
}