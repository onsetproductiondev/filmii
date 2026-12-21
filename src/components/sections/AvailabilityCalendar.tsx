"use client";

/* =============================================================
 * AVAILABILITY CALENDAR (website popup)
 *
 * Opened from "Check availability" in the gear viewer and the cart.
 *   - Category tabs on top (All gear, Cameras, Lenses, Lighting…);
 *     inside a category, pills for each item in it
 *   - Month grid. Under each date:
 *       one item → Free / "Booked 10 AM–2 PM" / Booked
 *       all gear → names of the gear that's booked that day
 *     (phones show coloured dots; details sit under the grid)
 *   - Selected day: every item with its free units and booked hours
 *
 * Data: /api/availability (gear, units and times only). Bookings are
 * made in the admin panel → Calendar.
 * ============================================================= */

import { AnimatePresence, motion } from "framer-motion";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useGear, type RentalEquipment } from "@/content/ContentProvider";
import { useAvailability } from "@/lib/availability";
import { lockScroll } from "@/lib/scroll-lock";
import { dayInfo, daysInMonth, nowIst, overlaps, shiftDay, timeLabel, weekdayMon0, type DayInfo, type PublicReservation } from "../../../shared/bookings";
import { GEAR_CATEGORIES, type GearCategory } from "../../../shared/schemas";

const CATEGORY_LABELS: Record<GearCategory, string> = {
  cameras: "Cameras",
  lenses: "Lenses",
  lighting: "Lights",
  tripods: "Tripods",
  grip: "Grip",
};

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTHS_AHEAD = 5;

const monthTitle = (y: number, m: number) =>
  new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-IN", { timeZone: "UTC", month: "long", year: "numeric" });
const longDay = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });

const ranges = (info: DayInfo) => info.ranges.map((r) => `${timeLabel(r.from)}–${timeLabel(r.to)}`).join(", ");

const STATE_STYLE: Record<DayInfo["state"], { dot: string; text: string; cell: string }> = {
  free: { dot: "bg-emerald-400", text: "text-emerald-300", cell: "bg-emerald-400/[0.04]" },
  partial: { dot: "bg-amber-400", text: "text-amber-200", cell: "bg-amber-400/[0.14]" },
  full: { dot: "bg-[#ff3b47]", text: "text-[#ff8a90]", cell: "bg-[#E1000F]/[0.18]" },
};

export default function AvailabilityCalendar({
  open,
  onClose,
  initialGearId,
}: {
  open: boolean;
  onClose: () => void;
  initialGearId?: string | null;
}) {
  if (typeof document === "undefined") return null;
  return createPortal(
    <AnimatePresence>{open && <CalendarDialog key="availability" onClose={onClose} initialGearId={initialGearId ?? null} />}</AnimatePresence>,
    document.body,
  );
}

function CalendarDialog({ onClose, initialGearId }: { onClose: () => void; initialGearId: string | null }) {
  const allGear = useGear();
  const today = nowIst().slice(0, 10);
  const [year, setYear] = useState(Number(today.slice(0, 4)));
  const [month, setMonth] = useState(Number(today.slice(5, 7)));
  const [gearId, setGearId] = useState<string | null>(initialGearId);
  // Opened from one item: start inside its category
  const [category, setCategory] = useState<GearCategory | "all">(
    () => allGear.find((g) => g.id === initialGearId)?.category ?? "all",
  );
  const [selected, setSelected] = useState(today);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const unlock = lockScroll();
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation(); // close only the calendar, not the viewer / cart behind it
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      unlock();
      window.removeEventListener("keydown", onKey, true);
    };
  }, [onClose]);

  const grid = useMemo(() => {
    const first = `${year}-${String(month).padStart(2, "0")}-01`;
    const lead = weekdayMon0(first);
    const total = Math.ceil((lead + daysInMonth(year, month)) / 7) * 7;
    const start = shiftDay(first, -lead);
    return Array.from({ length: total }, (_, i) => shiftDay(start, i));
  }, [year, month]);

  const availability = useAvailability(grid[0] ?? null, grid[grid.length - 1] ?? null);
  const inCategory = category === "all" ? allGear : allGear.filter((g) => g.category === category);
  const categories = GEAR_CATEGORIES.filter((c) => allGear.some((g) => g.category === c));
  const single = gearId ? (inCategory.find((g) => g.id === gearId) ?? null) : null;
  const gear = single ? [single] : inCategory;

  const byGear = useMemo(() => {
    const map = new Map<string, PublicReservation[]>();
    for (const r of availability.reservations) map.set(r.gearId, [...(map.get(r.gearId) ?? []), r]);
    return map;
  }, [availability.reservations]);

  const infoFor = (g: RentalEquipment, day: string) => dayInfo(byGear.get(g.id) ?? [], g.quantity, day);
  const bookedOn = (day: string) =>
    gear.filter((g) => (byGear.get(g.id) ?? []).some((r) => overlaps(r, `${day}T00:00`, `${shiftDay(day, 1)}T00:00`)));

  const thisMonth = Number(today.slice(0, 4)) * 12 + Number(today.slice(5, 7));
  const shown = year * 12 + month;
  const goMonth = (delta: number) => {
    const m0 = month - 1 + delta;
    setYear(year + Math.floor(m0 / 12));
    setMonth((((m0 % 12) + 12) % 12) + 1);
  };

  const subPill = (active: boolean) =>
    `shrink-0 rounded-full border px-3.5 py-1.5 text-[12px] font-medium transition-colors ${
      active ? "border-[#E1000F] bg-[#E1000F]/15 text-white" : "border-white/10 text-white/80 hover:border-white/40 hover:text-white"
    }`;

  const pill = (active: boolean) =>
    `shrink-0 rounded-full border px-4 py-2 text-[12.5px] font-semibold transition-colors ${
      active ? "border-[#EDE6DA] bg-[#EDE6DA] text-[#0B0A0A]" : "border-white/20 bg-white/[0.06] text-white/90 hover:border-white/40 hover:text-white"
    }`;

  return (
    <motion.div
      className="fixed inset-0 z-[260] flex items-end justify-center md:items-center md:p-8"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
    >
      <button type="button" aria-label="Close" onClick={onClose} className="absolute inset-0 bg-black/65 backdrop-blur-sm" />

      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label="Equipment availability"
        data-lenis-prevent
        initial={{ y: "100%" }}
        animate={{ y: 0 }}
        exit={{ y: "100%" }}
        transition={{ type: "spring", stiffness: 300, damping: 32 }}
        className="relative flex max-h-[94vh] w-full max-w-[1120px] flex-col overflow-hidden rounded-t-[26px] border border-white/15 bg-[#1A181E] text-white shadow-[0_40px_120px_-20px_rgba(0,0,0,0.9)] md:max-h-[90vh] md:rounded-[26px]"
      >
        <div className="flex-1 overflow-y-auto overscroll-contain" data-lenis-prevent>
          {/* ---------- Header (scrolls with the content) ---------- */}
          <div className="flex items-center justify-between gap-4 px-5 pb-2 pt-5 md:px-8 md:pt-6">
            <div className="flex min-w-0 items-baseline gap-3">
              <h2 className="font-display text-xl leading-none md:text-2xl">Check dates</h2>
              <span className="hidden items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-[#E1000F] sm:flex">
                <CalendarDays size={12} /> Availability
              </span>
            </div>
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              aria-label="Close availability"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/15 bg-black/40 transition-colors hover:border-[#EDE6DA] hover:bg-[#EDE6DA] hover:text-[#0B0A0A]"
            >
              <X size={16} />
            </button>
          </div>

          {/* ---------- Category tabs ---------- */}
          <div className="flex gap-2 overflow-x-auto px-5 pb-2 pt-3 [scrollbar-width:none] md:flex-wrap md:px-8">
            <button type="button" className={pill(category === "all")} onClick={() => (setCategory("all"), setGearId(null))}>
              All gear
            </button>
            {categories.map((c) => (
              <button key={c} type="button" className={pill(category === c)} onClick={() => (setCategory(c), setGearId(null))}>
                {CATEGORY_LABELS[c]}
                <span className="ml-1.5 opacity-50">{allGear.filter((g) => g.category === c).length}</span>
              </button>
            ))}
          </div>

          {/* ---------- Items inside the chosen category ---------- */}
          {category !== "all" && (
            <div className="flex gap-2 overflow-x-auto px-5 pb-3 pt-1 [scrollbar-width:none] md:flex-wrap md:px-8">
              <button type="button" className={subPill(gearId === null)} onClick={() => setGearId(null)}>
                All {CATEGORY_LABELS[category].toLowerCase()}
              </button>
              {inCategory.map((g) => (
                <button key={g.id} type="button" className={subPill(gearId === g.id)} onClick={() => setGearId(g.id)}>
                  {g.name}
                </button>
              ))}
            </div>
          )}
          <div className="h-3" />

          <div className="grid gap-5 px-3 pb-6 md:px-8 md:pb-8 lg:grid-cols-[minmax(0,1fr)_320px]">
            {/* ---------- Month ---------- */}
            <section className="overflow-hidden rounded-[20px] border border-white/[0.14] bg-[#222026]">
              <div className="flex items-center justify-between gap-3 border-b border-white/[0.12] px-3 py-3 md:px-4">
                <button
                  type="button"
                  onClick={() => goMonth(-1)}
                  disabled={shown <= thisMonth}
                  aria-label="Previous month"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-white/30 text-white transition-colors hover:border-[#EDE6DA] hover:bg-white/10 disabled:pointer-events-none disabled:opacity-25"
                >
                  <ChevronLeft size={16} />
                </button>
                <h3 className="font-display text-lg md:text-xl">{monthTitle(year, month)}</h3>
                <button
                  type="button"
                  onClick={() => goMonth(1)}
                  disabled={shown >= thisMonth + MONTHS_AHEAD}
                  aria-label="Next month"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-white/30 text-white transition-colors hover:border-[#EDE6DA] hover:bg-white/10 disabled:pointer-events-none disabled:opacity-25"
                >
                  <ChevronRight size={16} />
                </button>
              </div>

              <div className="grid grid-cols-7" role="grid" aria-label={monthTitle(year, month)}>
                {WEEKDAYS.map((w) => (
                  <div
                    key={w}
                    role="columnheader"
                    className="border-b border-white/[0.12] bg-white/[0.03] py-2.5 text-center font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-white/75 md:text-left md:pl-3"
                  >
                    {w}
                  </div>
                ))}
                {grid.map((day, i) => {
                  const outside = Number(day.slice(5, 7)) !== month;
                  const past = day < today;
                  const info = single ? infoFor(single, day) : null;
                  const booked = single ? [] : bookedOn(day);
                  const style = info ? STATE_STYLE[info.state] : null;
                  return (
                    <button
                      key={day}
                      type="button"
                      role="gridcell"
                      disabled={past}
                      aria-selected={day === selected}
                      onClick={() => setSelected(day)}
                      className={[
                        "relative flex min-h-[62px] flex-col items-center gap-1 border-b border-white/[0.11] p-1.5 text-left transition-colors md:min-h-[96px] md:items-stretch md:p-2.5",
                        (i + 1) % 7 !== 0 ? "border-r border-r-white/[0.11]" : "",
                        outside ? "opacity-50" : "",
                        past ? "cursor-default opacity-50" : "hover:bg-white/[0.08]",
                        style && !past ? style.cell : "",
                        day === selected ? "!bg-[#EDE6DA]/[0.14] shadow-[inset_0_0_0_2px_#EDE6DA]" : "",
                      ].join(" ")}
                    >
                      <span
                        className={`flex h-7 w-7 items-center justify-center rounded-full text-[13px] font-semibold tabular-nums ${
                          day === today ? "bg-[#E1000F] text-white" : "text-white"
                        }`}
                      >
                        {Number(day.slice(8))}
                      </span>

                      {/* Desktop: text under the date */}
                      {!past && (
                        <span className="hidden min-w-0 md:block">
                          {info && style ? (
                            <span className={`block text-[11px] font-semibold leading-tight ${style.text}`}>
                              {info.state === "free" ? "Free" : info.state === "full" ? "Fully booked" : "Booked"}
                              {info.state === "partial" && (
                                <span className="mt-0.5 line-clamp-2 block font-normal text-white/85">{ranges(info)}</span>
                              )}
                            </span>
                          ) : booked.length === 0 ? (
                            <span className="block text-[11px] text-emerald-300/80">All free</span>
                          ) : (
                            <span className="grid gap-0.5">
                              {booked.slice(0, 2).map((g) => {
                                const s = STATE_STYLE[infoFor(g, day).state];
                                return (
                                  <span key={g.id} className="flex min-w-0 items-center gap-1.5 text-[11px] leading-tight text-white/90">
                                    <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${s.dot}`} />
                                    <span className="truncate">{g.name}</span>
                                  </span>
                                );
                              })}
                              {booked.length > 2 && <span className="text-[10.5px] font-semibold text-[#EDE6DA]/85">+{booked.length - 2} more</span>}
                            </span>
                          )}
                        </span>
                      )}

                      {/* Phones: dots */}
                      {!past && (
                        <span className="flex gap-[3px] md:hidden" aria-hidden>
                          {info && style
                            ? info.state !== "free" && <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
                            : booked.slice(0, 3).map((g) => <span key={g.id} className={`h-1.5 w-1.5 rounded-full ${STATE_STYLE[infoFor(g, day).state].dot}`} />)}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-white/[0.12] px-4 py-3 text-[12px] text-white/85">
                <Legend dot="bg-emerald-400" label="Free" />
                <Legend dot="bg-amber-400" label="Booked some hours" />
                <Legend dot="bg-[#ff3b47]" label="Fully booked" />
                {availability.status === "loading" && <span className="ml-auto text-white/70">Checking…</span>}
                {availability.status === "error" && <span className="ml-auto text-amber-300/80">Couldn&apos;t load live bookings</span>}
              </div>
            </section>

            {/* ---------- Selected day ---------- */}
            <aside className="rounded-[20px] border border-white/[0.14] bg-[#222026] p-4 md:p-5">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-white/70">Selected day</p>
              <h3 className="mt-1.5 font-display text-xl leading-tight">{longDay(selected)}</h3>

              <ul className="mt-4 space-y-2">
                {gear.map((g) => {
                  const info = infoFor(g, selected);
                  const s = STATE_STYLE[info.state];
                  return (
                    <li key={g.id} className="rounded-xl border border-white/[0.12] bg-white/[0.05] px-3.5 py-3">
                      <div className="flex items-center justify-between gap-3">
                        <span className="flex min-w-0 items-center gap-2.5">
                          <span className={`h-2 w-2 shrink-0 rounded-full ${s.dot}`} />
                          <span className="truncate text-[14px] font-semibold text-[#EDE6DA]">{g.name}</span>
                        </span>
                        <span className={`shrink-0 text-[12px] font-semibold ${s.text}`}>
                          {info.state === "free" ? "Free all day" : info.state === "full" ? "Booked" : "Some hours"}
                        </span>
                      </div>
                      {info.state !== "free" && (
                        <p className="mt-1.5 pl-[18px] text-[12px] leading-relaxed text-white/80">
                          Booked {ranges(info)}
                          {g.quantity > 1 && ` · ${info.minFree} of ${g.quantity} still free`}
                          {info.state === "partial" && g.quantity === 1 && " · free the rest of the day"}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
              <p className="mt-4 text-[12px] leading-relaxed text-white/70">
                Times are in IST. Bookings are confirmed by call or WhatsApp after you send your cart.
              </p>
            </aside>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

function Legend({ dot, label }: { dot: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={`h-2 w-2 rounded-full ${dot}`} />
      {label}
    </span>
  );
}
