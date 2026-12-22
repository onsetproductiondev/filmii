"use client";

/* =============================================================
 * /work/<category>: shows the category's cards from the database
 * (admin panel → Videos → Work cards). It starts with the copy
 * saved at build time and swaps in newer cards when they arrive.
 * ============================================================= */

import Vortex from "@/components/vortex/Vortex";
import { ContentProvider, useWorkCategories } from "@/content/ContentProvider";
import type { WorkCategory } from "@/data/work";

export default function WorkCategoryView({ fallback }: { fallback: WorkCategory }) {
  return (
    <ContentProvider>
      <LiveVortex fallback={fallback} />
    </ContentProvider>
  );
}

function LiveVortex({ fallback }: { fallback: WorkCategory }) {
  const categories = useWorkCategories();
  const category = categories.find((c) => c.slug === fallback.slug) ?? fallback;
  // New key = fresh scene: the number of cards may have changed
  return <Vortex key={JSON.stringify(category)} category={category} />;
}
