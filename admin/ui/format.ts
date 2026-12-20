/* Formatting helpers: money, dates (India time), sizes. */

import type { GearCategory } from "../../shared/schemas";

export const CATEGORY_LABELS: Record<GearCategory, string> = {
  cameras: "Cameras",
  lenses: "Lenses",
  lighting: "Lighting",
  tripods: "Tripods",
  grip: "Grip",
};

export function rupees(amount: number): string {
  return `₹${amount.toLocaleString("en-IN")}`;
}

/** ₹1.2L / ₹3.4Cr style, for big KPI numbers. */
export function rupeesShort(amount: number): string {
  if (amount >= 1_00_00_000) return `₹${trim(amount / 1_00_00_000)}Cr`;
  if (amount >= 1_00_000) return `₹${trim(amount / 1_00_000)}L`;
  if (amount >= 1_000) return `₹${trim(amount / 1_000)}K`;
  return `₹${amount}`;
}

const trim = (n: number) => (n >= 100 ? Math.round(n).toString() : n.toFixed(1).replace(/\.0$/, ""));

export function count(n: number): string {
  return n.toLocaleString("en-IN");
}

const IST = "Asia/Kolkata";

export function dateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-IN", {
    timeZone: IST,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-IN", { timeZone: IST, day: "numeric", month: "short" });
}

/** "YYYY-MM-DD" → "20 Dec" */
export function dayLabel(day: string): string {
  return new Date(`${day}T12:00:00+05:30`).toLocaleDateString("en-IN", { timeZone: IST, day: "numeric", month: "short" });
}

/** "2 min ago", "3 h ago", "Yesterday", else a date. */
export function timeAgo(iso: string): string {
  const diff = Date.now() - Date.parse(iso);
  const min = Math.round(diff / 60_000);
  if (min < 1) return "Just now";
  if (min < 60) return `${min} min ago`;
  const hours = Math.round(min / 60);
  if (hours < 24) return `${hours} h ago`;
  if (hours < 48) return "Yesterday";
  return shortDate(iso);
}

export function bytes(n: number): string {
  if (n >= 1024 * 1024 * 1024) return `${Math.round((n / (1024 * 1024 * 1024)) * 10) / 10} GB`;
  if (n >= 1024 * 1024) return `${Math.round((n / (1024 * 1024)) * 10) / 10} MB`;
  if (n >= 1024) return `${Math.round(n / 1024)} KB`;
  return `${n} B`;
}

export function plural(n: number, word: string, many = `${word}s`): string {
  return `${count(n)} ${n === 1 ? word : many}`;
}

/** Digits only, for wa.me / tel: links. Adds India's 91 to plain 10-digit numbers. */
export function phoneDigits(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.length === 10 ? `91${digits}` : digits;
}

/** "3 days" / "4 hours" */
export function duration(unit: "day" | "hour", n: number): string {
  return plural(n, unit);
}

/** "2026-12-22T10:00" (India local) → "Tue, 22 Dec 2026 · 10 AM" */
export function localDateTime(local: string): string {
  const d = new Date(`${local}:00Z`);
  const date = d.toLocaleDateString("en-IN", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short", year: "numeric" });
  return `${date} · ${clock(local.slice(11, 16))}`;
}

/** "14:00" → "2 PM", "09:30" → "9:30 AM", "24:00" → "midnight" */
export function clock(hhmm: string): string {
  if (hhmm === "24:00") return "midnight";
  const [h = 0, m = 0] = hhmm.split(":").map(Number);
  const hour = h % 24;
  const suffix = hour < 12 ? "AM" : "PM";
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return m === 0 ? `${h12} ${suffix}` : `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

/** "2026-12-22" → "22 Dec" (no time zone shift) */
export function shortDay(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", day: "numeric", month: "short" });
}
