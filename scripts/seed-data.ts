/* =============================================================
 * The site's original hard-coded data (gear, work, contacts,
 * Rate Calculator prices) turned into one validated content
 * snapshot.
 *
 * Used by:
 *   scripts/make-seed.ts    → fills the database the first time
 *   scripts/pull-content.ts → last-resort fallback if the live
 *                             database can't be reached at build time
 *
 * Throws (with the item's id) if anything is invalid.
 * ============================================================= */

import { rentalEquipment } from "../src/lib/rental-equipment";
import { CATEGORIES } from "../src/data/work";
import { CALL_LINES, STUDIO_NAME, WHATSAPP_NUMBER } from "../src/lib/contact-config";
import {
  ContentSnapshotSchema,
  GearSchema,
  SiteSettingsSchema,
  WorkCategorySchema,
  WorkItemSchema,
  type ContentSnapshot,
} from "../shared/schemas";

function check<T>(label: string, parse: () => T): T {
  try {
    return parse();
  } catch (err) {
    throw new Error(`${label} is invalid: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export function seedSnapshot(): ContentSnapshot {
  const gear = rentalEquipment.map((g, i) =>
    check(`gear "${g.id}"`, () =>
      GearSchema.parse({
        id: g.id,
        name: g.name,
        family: g.family,
        category: g.category,
        shortSpec: g.shortSpec,
        description: g.description,
        image: g.image,
        pricePerDay: 0, // no prices in the code; set them in the admin panel
        quantity: 1,
        sortOrder: (i + 1) * 10, // gaps of 10 leave room to insert items in between
        visible: true,
      }),
    ),
  );

  const workCategories = CATEGORIES.map((c, ci) => ({
    ...check(`work category "${c.slug}"`, () =>
      WorkCategorySchema.parse({ slug: c.slug, title: c.title, tagline: c.tagline, sortOrder: (ci + 1) * 10 }),
    ),
    items: c.items.map((w, i) =>
      check(`work item "${w.id}"`, () =>
        WorkItemSchema.parse({ ...w, categorySlug: c.slug, sortOrder: (i + 1) * 10, visible: true }),
      ),
    ),
  }));

  const ids = workCategories.flatMap((c) => c.items.map((i) => i.id));
  const duplicates = ids.filter((id, i) => ids.indexOf(id) !== i);
  if (duplicates.length) throw new Error(`Work item ids must be unique. Duplicates: ${duplicates.join(", ")}`);

  const settings = check("settings", () =>
    SiteSettingsSchema.parse({
      studioName: STUDIO_NAME,
      callLines: CALL_LINES,
      whatsappNumber: WHATSAPP_NUMBER,
      // Copied from RateCalculator.tsx
      rateCard: {
        projectBase: { mv: 50000, ep: 85000, commercial: 110000, realestate: 30000 },
        crew: { minimal: 18000, standard: 35000, full: 70000 },
        camera: { fx9: 10000, red: 20000, arri: 30000 },
        vfx: 40000,
      },
    }),
  );

  return ContentSnapshotSchema.parse({
    version: 1,
    generatedAt: new Date(0).toISOString(),
    gear,
    workCategories,
    settings,
  });
}