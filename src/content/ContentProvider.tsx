"use client";

/* =============================================================
 * SITE CONTENT (gear, prices, ...) from the database
 *
 * 1. The page first shows the copy saved at build time
 *    (src/generated/content.json), so nothing is ever empty.
 * 2. Right after it loads, it asks /api/content for the latest
 *    data and swaps it in. Changes made in the admin panel show
 *    up within ~30 seconds, without a new deploy.
 * 3. It checks again when the visitor comes back to the tab.
 *
 * Every reply is validated with the shared schemas. If anything
 * is wrong (offline, bad data, local `npm run dev` with no API),
 * the saved copy simply stays on screen.
 * ============================================================= */

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { ContentSnapshotSchema, type ContentSnapshot, type Gear, type PublicWorkCategory, type RateCard } from "../../shared/schemas";
import savedContent from "@/generated/content.json";

/** A piece of rental gear as the site shows it. */
export type RentalEquipment = Gear;

/* Checked once when the site is built: a broken saved file stops the build here */
const BUILD_CONTENT: ContentSnapshot = ContentSnapshotSchema.parse(savedContent);

/** Don't ask the API again within this time when the visitor returns to the tab */
const REFRESH_GAP_MS = 60_000;

type ContentContextValue = {
  content: ContentSnapshot;
  /** "saved" until fresh data from the database has arrived */
  source: "saved" | "live";
  /** true once the first check for fresh data is over (it worked or it failed) */
  checked: boolean;
};

/** Newest data fetched in this visit. The next page starts with it right away instead of waiting for the database again. */
let latestContent: ContentSnapshot | null = null;

const ContentContext = createContext<ContentContextValue | null>(null);

async function fetchLatest(signal: AbortSignal): Promise<ContentSnapshot | null> {
  try {
    const res = await fetch("/api/content", { signal, headers: { Accept: "application/json" } });
    if (!res.ok || !(res.headers.get("Content-Type") ?? "").includes("application/json")) return null;
    const parsed = ContentSnapshotSchema.safeParse(await res.json());
    if (!parsed.success) {
      console.warn("[content] Ignoring invalid content from /api/content", parsed.error.issues);
      return null;
    }
    return parsed.data;
  } catch {
    // Offline, aborted, or no API (local dev): keep what we have
    return null;
  }
}

export function ContentProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ContentContextValue>(() =>
    latestContent
      ? { content: latestContent, source: "live", checked: true }
      : { content: BUILD_CONTENT, source: "saved", checked: false },
  );

  useEffect(() => {
    const controller = new AbortController();
    let lastFetch = 0;

    const refresh = () => {
      lastFetch = Date.now();
      void fetchLatest(controller.signal).then((latest) => {
        if (latest) {
          latestContent = latest;
          setState({ content: latest, source: "live", checked: true });
        } else if (!controller.signal.aborted) setState((s) => (s.checked ? s : { ...s, checked: true }));
      });
    };

    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - lastFetch > REFRESH_GAP_MS) refresh();
    };

    refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      controller.abort();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  return <ContentContext.Provider value={state}>{children}</ContentContext.Provider>;
}

function useContent(): ContentContextValue {
  const value = useContext(ContentContext);
  if (!value) throw new Error("useContent must be used inside <ContentProvider>");
  return value;
}

/** All gear shown on the website (hidden items are already left out), in display order. */
export function useGear(): RentalEquipment[] {
  const { content } = useContent();
  return content.gear;
}

/** Gear of one category, in display order. */
export function useGearInCategory(category: string | null): RentalEquipment[] {
  const gear = useGear();
  return useMemo(() => gear.filter((g) => g.category === category), [gear, category]);
}

/**
 * Work categories with their cards (edited in the admin panel → Videos).
 * Keeps the same object until something really changed, so the 3D work
 * page isn't rebuilt every time the content is checked again.
 */
export function useWorkCategories(): PublicWorkCategory[] {
  const { content } = useContent();
  const text = JSON.stringify(content.workCategories);
  return useMemo(() => JSON.parse(text) as PublicWorkCategory[], [text]);
}

/** False while the first check for fresh data is still running. */
export function useContentChecked(): boolean {
  return useContent().checked;
}

/** Prices for the "Plan your production" calculator (edited in the admin panel). */
export function useRateCard(): RateCard {
  const { content } = useContent();
  return content.settings.rateCard;
}

/** "₹2,500" (Indian digit grouping). */
export function formatRupees(amount: number): string {
  return `₹${amount.toLocaleString("en-IN")}`;
}

/** True when a price is set. 0 means "on request". */
export const hasPrice = (gear: Pick<Gear, "pricePerDay">) => gear.pricePerDay > 0;