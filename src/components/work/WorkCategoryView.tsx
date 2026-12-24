"use client";

/* =============================================================
 * /work/<category>: shows the category's cards from the database
 * (admin panel → Videos → Work cards). It starts with the copy
 * saved at build time and swaps in newer cards when they arrive.
 * ============================================================= */

import { useEffect, useState } from "react";
import Vortex from "@/components/vortex/Vortex";
import { ContentProvider, useContentChecked, useWorkCategories } from "@/content/ContentProvider";
import type { WorkCategory } from "@/data/work";

export default function WorkCategoryView({ fallback }: { fallback: WorkCategory }) {
  return (
    <ContentProvider>
      <LiveVortex fallback={fallback} />
    </ContentProvider>
  );
}

/** The scene waits this long for the newest cards, so it is built (and flies in) only once. */
const MAX_WAIT_MS = 1200;

function LiveVortex({ fallback }: { fallback: WorkCategory }) {
  const categories = useWorkCategories();
  const category = categories.find((c) => c.slug === fallback.slug) ?? fallback;
  const checked = useContentChecked();
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setWaited(true), MAX_WAIT_MS);
    return () => window.clearTimeout(t);
  }, []);
  // New key = fresh scene: the number of cards may have changed
  return <Vortex key={JSON.stringify(category)} category={category} ready={checked || waited} />;
}
