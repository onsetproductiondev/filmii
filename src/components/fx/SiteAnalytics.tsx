"use client";

/* =============================================================
 * Counts visits and "Rent to cart" presses for the admin dashboard.
 *   - one page view per page load
 *   - one cart add each time gear goes into the cart
 * Renders nothing. No cookies; the server only keeps daily counts.
 * ============================================================= */

import { useEffect, useRef } from "react";
import { useCart } from "@/context/CartContext";
import { trackEvent } from "@/lib/send-lead";

export default function SiteAnalytics() {
  const { lastAdded } = useCart();
  const lastSeen = useRef<number | null>(null);

  // Page view (StrictMode runs effects twice in dev; the ref stops a double count)
  const viewed = useRef(false);
  useEffect(() => {
    if (viewed.current) return;
    viewed.current = true;
    trackEvent({ kind: "view" });
  }, []);

  // "Rent to cart": lastAdded.at changes on every add
  useEffect(() => {
    if (!lastAdded || lastAdded.at === lastSeen.current) return;
    lastSeen.current = lastAdded.at;
    trackEvent({ kind: "cart_add", gearId: lastAdded.id });
  }, [lastAdded]);

  return null;
}
