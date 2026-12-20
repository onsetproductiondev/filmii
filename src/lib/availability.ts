"use client";

/* =============================================================
 * Booked times for the website calendar and the cart check.
 * Reads GET /api/availability (only gear, units and times; no
 * customer details). Answers are kept for 30 seconds per range,
 * so opening the calendar twice doesn't ask the server twice.
 * ============================================================= */

import { useEffect, useState } from "react";
import { AvailabilityResponseSchema, type PublicReservation } from "../../shared/bookings";

const CACHE_MS = 30_000;
const cache = new Map<string, { at: number; data: PublicReservation[] }>();

async function fetchRange(from: string, to: string, signal: AbortSignal): Promise<PublicReservation[]> {
  const key = `${from}|${to}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.data;

  const res = await fetch(`/api/availability?from=${from}&to=${to}`, { signal, headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`Availability ${res.status}`);
  const parsed = AvailabilityResponseSchema.safeParse(await res.json());
  if (!parsed.success) throw new Error("Invalid availability reply");
  cache.set(key, { at: Date.now(), data: parsed.data.reservations });
  return parsed.data.reservations;
}

export type AvailabilityState =
  | { status: "loading"; reservations: PublicReservation[] }
  | { status: "ready"; reservations: PublicReservation[] }
  | { status: "error"; reservations: PublicReservation[] };

/** Bookings touching the days from…to (both "YYYY-MM-DD", to included). Pass null to skip. */
export function useAvailability(from: string | null, to: string | null): AvailabilityState {
  const key = from && to ? `${from}|${to}` : null;
  // The last answer, tagged with the range it belongs to
  const [result, setResult] = useState<{ key: string; status: "ready" | "error"; reservations: PublicReservation[] } | null>(null);

  useEffect(() => {
    if (!from || !to || !key) return;
    const controller = new AbortController();
    fetchRange(from, to, controller.signal)
      .then((reservations) => setResult({ key, status: "ready", reservations }))
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        console.warn("[availability]", err);
        // No API (local `npm run dev`) or offline: show everything as free, with a note
        setResult({ key, status: "error", reservations: [] });
      });
    return () => controller.abort();
  }, [from, to, key]);

  if (!result) return { status: "loading", reservations: [] };
  // A new range is loading: keep showing the last answer meanwhile
  if (result.key !== key) return { status: "loading", reservations: result.reservations };
  return { status: result.status, reservations: result.reservations };
}
