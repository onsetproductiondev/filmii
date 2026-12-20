"use client";

/* =============================================================
 * RENTAL CART SIDEBAR  —  "Call sheet" design
 *
 * Opens from the right (full screen on phones) when the cart
 * pop-up or the navbar bag is clicked.
 *
 *  1. Gear list grouped by category (cameras, lenses, lighting…):
 *     quantity + days for each item, or hours when the gear is
 *     rented by the hour (never below its minimum hours), remove.
 *  2. Compact summary strip on top: units, longest, estimate.
 *     Warm "bone" white (#EDE6DA) is used as the second accent.
 *  3. "Pickup": date + time, checked live against the calendar
 *     ("Check calendar" opens the availability popup).
 *  4. "Your details": name, email, city (all required).
 *  4. Two buttons: CALL TO BOOK and WHATSAPP.
 *     Whichever is pressed, the details + gear list are first
 *     saved as an order (shown in the admin panel → Orders),
 *     then the phone dialer / WhatsApp opens.
 *
 * Rendered into <body> (portal) so it always opens on top, even
 * over the gear viewer.
 * ============================================================= */

import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUpRight,
  Box,
  Calendar,
  CalendarDays,
  Check,
  CircleCheck,
  Clock,
  Layers,
  Mail,
  MapPin,
  Minus,
  Phone,
  Plus,
  ShoppingBag,
  Trash2,
  TriangleAlert,
  User,
  X,
} from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MAX_DAYS, MAX_HOURS, MAX_QTY, useCart, type CartItem } from "@/context/CartContext";
import { formatRupees, useGear, type RentalEquipment } from "@/content/ContentProvider";
import { useAvailability } from "@/lib/availability";
import AvailabilityCalendar from "@/components/sections/AvailabilityCalendar";
import { addHours, lineHours, nowIst, peakUnits, shiftDay, timeLabel, TIME_SLOTS } from "../../../shared/bookings";
import { useSound } from "@/components/fx/SoundProvider";
import { CALL_LINES, STUDIO_NAME, WHATSAPP_NUMBER } from "@/lib/contact-config";
import { sendEnquiry } from "@/lib/send-lead";
import { lockScroll } from "@/lib/scroll-lock";

type Method = "call" | "whatsapp";

const FORM_ID = "rental-cart-form";
const BONE = "#EDE6DA";

/** "2 days" / "4 hours" */
const durationText = (i: CartItem) =>
  i.unit === "hour" ? `${i.hours} hour${i.hours === 1 ? "" : "s"}` : `${i.days} day${i.days === 1 ? "" : "s"}`;

/** "• Sony FX3 × 1 · 2 days" lines, used in the WhatsApp message */
const gearLines = (cart: CartItem[]) => cart.map((i) => `• ${i.name} × ${i.quantity} · ${durationText(i)}`).join("\n");

/** Hours the item is out for (days count as 24 h) */
const itemHours = (i: CartItem) => lineHours(i.unit, i.unit === "hour" ? i.hours : i.days);

/** Price for one cart line, or null when that rate isn't set */
function lineCost(i: CartItem, g: RentalEquipment | undefined): number | null {
  if (!g) return null;
  const rate = i.unit === "hour" ? g.pricePerHour : g.pricePerDay;
  return rate > 0 ? rate * i.quantity * (i.unit === "hour" ? i.hours : i.days) : null;
}

/** "Tue, 22 Dec · 10 AM" */
const pickupText = (date: string, time: string) =>
  `${new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" })} · ${timeLabel(time)}`;

/** Order + titles of the gear groups in the cart */
const GROUPS: { key: CartItem["category"]; label: string }[] = [
  { key: "cameras", label: "Cameras" },
  { key: "lenses", label: "Lenses" },
  { key: "lighting", label: "Lighting" },
  { key: "tripods", label: "Tripods" },
  { key: "grip", label: "Grip" },
];

/** Split the cart into its category groups (empty groups are skipped) */
const groupCart = (cart: CartItem[]) => {
  const known = GROUPS.map((g) => ({ ...g, items: cart.filter((i) => i.category === g.key) }));
  const other = cart.filter((i) => !GROUPS.some((g) => g.key === i.category));
  return [...known, { key: "other", label: "Other", items: other }].filter((g) => g.items.length > 0);
};

/** Film-grain noise (same recipe as .bg-grain in globals.css) */
const NOISE =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0.7 0 0 0 -0.42'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";

export default function CartDrawer() {
  const { cart, isCartOpen, setIsCartOpen } = useCart();

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {isCartOpen && <Drawer key="cart-drawer" onClose={() => setIsCartOpen(false)} empty={cart.length === 0} />}
    </AnimatePresence>,
    document.body,
  );
}

function Drawer({ onClose, empty }: { onClose: () => void; empty: boolean }) {
  const { cart, removeFromCart, updateDays, updateQuantity, updateUnit, updateHours, clearCart, totalItems } = useCart();
  const allGear = useGear();
  const gearById = new Map(allGear.map((g) => [g.id, g]));
  const { playHoverSound, playShutterSound } = useSound();
  const closeRef = useRef<HTMLButtonElement>(null);

  const [form, setForm] = useState({ name: "", email: "", city: "" });
  // Pickup date + time (India time). Date starts empty so the visitor picks one.
  const today = nowIst().slice(0, 10);
  const [pickup, setPickup] = useState({ date: "", time: "10:00" });
  const [calendarOpen, setCalendarOpen] = useState(false);
  // Set after a Call / WhatsApp press: shows the "details sent" note
  const [sentVia, setSentVia] = useState<Method | null>(null);

  const primary = CALL_LINES[0];
  const longestHours = cart.reduce((max, i) => Math.max(max, itemHours(i)), 0);
  const longest =
    longestHours % 24 === 0 ? `${longestHours / 24} day${longestHours === 24 ? "" : "s"}` : `${longestHours} h`;
  const costs = cart.map((i) => lineCost(i, gearById.get(i.id)));
  const estimate = costs.reduce<number>((sum, c) => sum + (c ?? 0), 0);
  const someUnpriced = costs.some((c) => c === null);
  const estimateText = estimate === 0 ? "On request" : `${formatRupees(estimate)}${someUnpriced ? "+" : ""}`;

  /* Live check: is every item free for its whole rental, starting at pickup? */
  const startAt = pickup.date ? `${pickup.date}T${pickup.time}` : null;
  const lastDay = startAt ? addHours(startAt, longestHours || 24).slice(0, 10) : null;
  const availability = useAvailability(pickup.date || null, lastDay);
  const clashes =
    startAt && availability.status === "ready"
      ? cart.filter((i) => {
          const g = gearById.get(i.id);
          if (!g) return false;
          const endAt = addHours(startAt, itemHours(i));
          const out = peakUnits(
            availability.reservations.filter((r) => r.gearId === i.id),
            startAt,
            endAt,
          );
          return out + i.quantity > g.quantity;
        })
      : [];
  const groups = groupCart(cart);

  // Lock page scroll + close on Escape
  useEffect(() => {
    const unlock = lockScroll();
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      unlock();
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  /* Both buttons submit the form, so the browser checks name / email / city first.
   * Only when all three are valid does this run. */
  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const method: Method = submitter?.value === "whatsapp" ? "whatsapp" : "call";

    const name = form.name.trim();
    const email = form.email.trim();
    const city = form.city.trim();
    const items = gearLines(cart);
    const when = pickup.date ? pickupText(pickup.date, pickup.time) : "";

    playShutterSound();

    // 1. Save the order for the studio (runs in the background)
    void sendEnquiry({
      name,
      email,
      city,
      method,
      startAt: startAt ?? undefined,
      items: cart.map((i) => ({
        gearId: i.id,
        quantity: i.quantity,
        unit: i.unit,
        duration: i.unit === "hour" ? i.hours : i.days,
      })),
    });

    // 2. Open the dialer / WhatsApp (must happen right away, inside the click)
    if (method === "whatsapp") {
      const text =
        `Hi ${STUDIO_NAME}, I'd like to rent:\n${items}\n\n` +
        (when ? `Pickup: ${when}\n` : "") +
        `Name: ${name}\nCity: ${city}\nEmail: ${email}`;
      window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
    } else if (primary) {
      window.location.href = `tel:${primary.tel}`;
    }

    setSentVia(method);
  };

  return (
    <>
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.35 }}
        onClick={onClose}
        className="fixed inset-0 z-[230] bg-black/80 backdrop-blur-md"
      />

      {/* Panel */}
      <motion.aside
        role="dialog"
        aria-modal="true"
        aria-label="Rental cart"
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        exit={{ x: "100%" }}
        transition={{ type: "spring", stiffness: 240, damping: 32, mass: 0.9 }}
        className="fixed inset-y-0 right-0 z-[240] flex w-full max-w-[480px] flex-col overflow-hidden bg-[#0C0A0A] text-white shadow-[-40px_0_120px_-20px_rgba(0,0,0,0.9)] sm:border-l sm:border-white/[0.06]"
      >
        {/* Film-grain noise + film-strip edge */}
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div
            className="absolute inset-0 opacity-[0.09] mix-blend-screen"
            style={{ backgroundImage: NOISE, backgroundSize: "160px 160px", backgroundRepeat: "repeat" }}
          />
          <div
            className="absolute inset-y-0 left-0 hidden w-[10px] border-r border-white/[0.05] bg-black/60 sm:block"
            style={{
              backgroundImage:
                "linear-gradient(to bottom, transparent 0 7px, rgba(237,230,218,0.07) 7px 15px, transparent 15px 22px)",
              backgroundSize: "4px 22px",
              backgroundPosition: "center top",
              backgroundRepeat: "repeat-y",
            }}
          />
        </div>

        {/* ---------- Header ---------- */}
        <header className="relative px-5 pb-5 pt-[calc(1.25rem+env(safe-area-inset-top))] sm:pl-8 sm:pr-7">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <h3 className="font-display text-[2rem] font-bold leading-[0.95] tracking-tight sm:text-[2.4rem]">
                Your{" "}
                <span className="font-serif text-[1.08em] font-normal italic text-[#E1000F]">kit list</span>
              </h3>
            </div>

            <button
              ref={closeRef}
              type="button"
              onClick={() => {
                playHoverSound();
                onClose();
              }}
              aria-label="Close rental cart"
              className="group relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.03] text-neutral-300 transition-all duration-300 hover:border-[#E1000F]/60 hover:bg-[#E1000F]/10 hover:text-white"
            >
              <X className="h-[18px] w-[18px] transition-transform duration-300 group-hover:rotate-90" />
            </button>
          </div>

          {/* Count chips */}
          {!empty && (
            <div className="mt-4 flex items-center gap-2 text-[12.5px]">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EDE6DA] px-3 py-1 font-semibold text-[#0B0A0A]">
                <ShoppingBag className="h-3.5 w-3.5" />
                {totalItems} item{totalItems === 1 ? "" : "s"}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#EDE6DA]/20 px-3 py-1 font-medium text-[#EDE6DA]/80">
                <Layers className="h-3.5 w-3.5" />
                {groups.length} categor{groups.length === 1 ? "y" : "ies"}
              </span>
            </div>
          )}

          <div className="absolute inset-x-5 bottom-0 h-px bg-gradient-to-r from-transparent via-white/15 to-transparent sm:left-8 sm:right-7" />
        </header>

        {empty ? (
          /* ---------- Empty ---------- */
          <div className="relative flex flex-1 flex-col items-center justify-center px-8 text-center">
            <div className="mb-7 flex h-28 w-28 items-center justify-center rounded-3xl border border-white/[0.07] bg-[#141213]">
              <ShoppingBag className="h-10 w-10 text-neutral-600" strokeWidth={1.4} />
            </div>
            <p className="font-display text-2xl font-bold">
              Nothing on the <span className="font-serif font-normal italic text-[#E1000F]">slate</span> yet
            </p>
            <p className="mt-2 max-w-xs text-sm leading-relaxed text-neutral-500">
              Open any camera, lens or light in the Equipment section and press{" "}
              <span className="text-neutral-200">Rent to cart</span>.
            </p>
            <button
              type="button"
              onClick={() => {
                onClose();
                document.getElementById("equipment")?.scrollIntoView({ behavior: "smooth" });
              }}
              className="group mt-7 inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#0B0A0A] transition-all hover:gap-3 hover:bg-[#E1000F] hover:text-white"
            >
              Browse equipment
              <ArrowUpRight className="h-4 w-4 transition-transform group-hover:rotate-45" />
            </button>
          </div>
        ) : (
          <>
            {/* ---------- Scrolling body ---------- */}
            <div className="relative flex-1 overflow-y-auto overscroll-contain px-5 pb-6 pt-5 [scrollbar-color:rgba(255,255,255,0.12)_transparent] [scrollbar-width:thin] sm:pl-8 sm:pr-7">
              {/* ---------- Summary (compact, scrolls with the list) ---------- */}
              <div className="mb-6 flex items-stretch overflow-hidden rounded-xl border border-[#EDE6DA]/10 bg-[#EDE6DA]/[0.03]">
                <Stat label="Units" value={String(totalItems)} />
                <Stat label="Longest" value={longest} />
                <Stat label="Estimate" value={estimateText} accent />
              </div>

              <SectionLabel index="01" title="Gear" />

              <div className="space-y-6">
                {groups.map((group) => (
                  <section key={group.key}>
                    <div className="mb-2.5 flex items-center justify-between">
                      <h5 className="font-display text-[15px] font-bold tracking-tight text-[#EDE6DA]">{group.label}</h5>
                      <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#EDE6DA]/10 px-1.5 text-[11px] font-semibold text-[#EDE6DA]">
                        {group.items.length}
                      </span>
                    </div>

                    <ul className="space-y-3">
                      <AnimatePresence initial={false}>
                        {group.items.map((item) => (
                          <motion.li
                            key={item.id}
                            layout
                            initial={{ opacity: 0, y: 14, scale: 0.98 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, x: 80, transition: { duration: 0.22 } }}
                            transition={{ type: "spring", stiffness: 320, damping: 30 }}
                            className="relative overflow-hidden rounded-2xl border border-[#EDE6DA]/[0.09] bg-gradient-to-b from-[#EDE6DA]/[0.05] to-[#EDE6DA]/[0.015] p-3.5"
                          >
                            <div className="flex gap-3.5">
                              <span className="relative h-[84px] w-[84px] shrink-0 overflow-hidden rounded-xl bg-[#161415] ring-1 ring-[#EDE6DA]/[0.08] sm:h-24 sm:w-24">
                                <Image src={item.image} alt={item.name} fill sizes="96px" className="object-contain p-2" />
                              </span>

                              <div className="flex min-w-0 flex-1 flex-col">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0 pt-0.5">
                                    <span className="block font-mono text-[9.5px] font-semibold uppercase tracking-[0.22em] text-[#E1000F]">
                                      {item.family}
                                    </span>
                                    <h4 className="mt-1 truncate font-display text-[17px] font-bold leading-tight tracking-tight text-[#EDE6DA]">
                                      {item.name}
                                    </h4>
                                    <p className="mt-0.5 truncate text-[11.5px] text-neutral-500">{item.shortSpec}</p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      playHoverSound();
                                      removeFromCart(item.id);
                                    }}
                                    aria-label={`Remove ${item.name}`}
                                    className="-mr-1 -mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-neutral-600 transition-colors hover:bg-white/[0.06] hover:text-white"
                                  >
                                    <Trash2 className="h-[15px] w-[15px]" />
                                  </button>
                                </div>

                                <div className="mt-auto flex flex-wrap gap-1.5 pt-2.5">
                                  <Tag icon={<Box className="h-3 w-3" />}>
                                    {item.quantity} unit{item.quantity === 1 ? "" : "s"}
                                  </Tag>
                                  <Tag icon={item.unit === "hour" ? <Clock className="h-3 w-3" /> : <Calendar className="h-3 w-3" />}>
                                    {durationText(item)}
                                  </Tag>
                                  {(() => {
                                    const cost = lineCost(item, gearById.get(item.id));
                                    return (
                                      <Tag icon={<Layers className="h-3 w-3" />} strong>
                                        {cost === null ? "Rate on request" : formatRupees(cost)}
                                      </Tag>
                                    );
                                  })()}
                                </div>
                              </div>
                            </div>

                            {(() => {
                              const g = gearById.get(item.id);
                              if (!g || g.pricePerHour <= 0) return null;
                              const seg = (active: boolean) =>
                                `flex-1 rounded-lg px-3 py-2 text-[12px] font-semibold transition-colors ${
                                  active ? "bg-[#EDE6DA] text-[#0B0A0A]" : "text-[#EDE6DA]/70 hover:text-[#EDE6DA]"
                                }`;
                              return (
                                <div className="mt-3.5 flex gap-1 rounded-xl border border-[#EDE6DA]/[0.09] bg-black/40 p-1" role="group" aria-label={`Rent ${item.name} by`}>
                                  <button type="button" className={seg(item.unit === "day")} aria-pressed={item.unit === "day"} onClick={() => updateUnit(item.id, "day", g.minHours)}>
                                    Per day{g.pricePerDay > 0 && <span className="font-normal opacity-70"> · {formatRupees(g.pricePerDay)}</span>}
                                  </button>
                                  <button type="button" className={seg(item.unit === "hour")} aria-pressed={item.unit === "hour"} onClick={() => updateUnit(item.id, "hour", g.minHours)}>
                                    Per hour<span className="font-normal opacity-70"> · {formatRupees(g.pricePerHour)}</span>
                                  </button>
                                </div>
                              );
                            })()}

                            <div className="mt-2 grid grid-cols-2 gap-2">
                              <Stepper
                                label="Qty"
                                value={item.quantity}
                                max={MAX_QTY}
                                onChange={(v) => updateQuantity(item.id, v)}
                                itemName={item.name}
                              />
                              {item.unit === "hour" ? (
                                <Stepper
                                  label="Hours"
                                  icon
                                  value={item.hours}
                                  min={gearById.get(item.id)?.minHours ?? 1}
                                  max={MAX_HOURS}
                                  onChange={(v) => updateHours(item.id, v, gearById.get(item.id)?.minHours ?? 1)}
                                  itemName={item.name}
                                />
                              ) : (
                                <Stepper
                                  label="Days"
                                  icon
                                  value={item.days}
                                  max={MAX_DAYS}
                                  onChange={(v) => updateDays(item.id, v)}
                                  itemName={item.name}
                                />
                              )}
                            </div>
                            {item.unit === "hour" && (
                              <p className="mt-2 text-[11px] text-[#EDE6DA]/50">
                                Minimum {gearById.get(item.id)?.minHours ?? 1} hours for this item.
                              </p>
                            )}
                          </motion.li>
                        ))}
                      </AnimatePresence>
                    </ul>
                  </section>
                ))}
              </div>

              {/* ---------- Your details ---------- */}
              <form id={FORM_ID} onSubmit={handleSubmit} className="mt-9">
                {/* ---------- Pickup ---------- */}
                <SectionLabel index="02" title="Pickup" />
                <div className="grid grid-cols-[1.3fr_1fr] gap-2.5">
                  <label className="group/field relative block">
                    <span className="pointer-events-none absolute left-4 top-[9px] font-mono text-[9.5px] font-semibold uppercase tracking-[0.2em] text-neutral-500">
                      Date <span className="text-[#E1000F]">*</span>
                    </span>
                    <input
                      type="date"
                      name="pickupDate"
                      required
                      min={today}
                      max={shiftDay(today, 180)}
                      value={pickup.date}
                      onChange={(e) => setPickup((p) => ({ ...p, date: e.target.value }))}
                      className="block h-[58px] w-full rounded-2xl border border-white/[0.08] bg-white/[0.025] px-4 pb-2 pt-6 text-[15px] text-white outline-none transition-all [color-scheme:dark] hover:border-white/[0.16] focus:border-[#E1000F]/70 focus:shadow-[0_0_0_4px_rgba(225,0,15,0.10)] [&:user-invalid]:border-red-500/60"
                    />
                  </label>
                  <label className="relative block">
                    <span className="pointer-events-none absolute left-4 top-[9px] font-mono text-[9.5px] font-semibold uppercase tracking-[0.2em] text-neutral-500">
                      Time
                    </span>
                    <select
                      name="pickupTime"
                      value={pickup.time}
                      onChange={(e) => setPickup((p) => ({ ...p, time: e.target.value }))}
                      className="block h-[58px] w-full appearance-none rounded-2xl border border-white/[0.08] bg-white/[0.025] px-4 pb-2 pt-6 text-[15px] text-white outline-none transition-all [color-scheme:dark] hover:border-white/[0.16] focus:border-[#E1000F]/70 focus:shadow-[0_0_0_4px_rgba(225,0,15,0.10)]"
                    >
                      {TIME_SLOTS.map((t) => (
                        <option key={t} value={t} className="bg-[#0C0A0A]">
                          {timeLabel(t)}
                        </option>
                      ))}
                    </select>
                    <Clock className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
                  </label>
                </div>

                {/* Live availability check */}
                <div className="mt-2.5 flex flex-wrap items-start justify-between gap-x-3 gap-y-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3.5 py-3 text-[12.5px] leading-relaxed">
                  <span className="min-w-0 flex-1">
                    {!startAt ? (
                      <span className="text-neutral-500">Pick a date to check your gear is free.</span>
                    ) : availability.status === "loading" ? (
                      <span className="text-neutral-500">Checking availability…</span>
                    ) : availability.status === "error" ? (
                      <span className="text-neutral-500">We&apos;ll confirm availability when you call or message.</span>
                    ) : clashes.length === 0 ? (
                      <span className="flex items-start gap-2 text-emerald-300">
                        <CircleCheck className="mt-0.5 h-4 w-4 shrink-0" />
                        All gear is free from {pickupText(pickup.date, pickup.time)}.
                      </span>
                    ) : (
                      <span className="flex items-start gap-2 text-amber-300">
                        <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>
                          {clashes.map((c) => c.name).join(", ")} {clashes.length === 1 ? "is" : "are"} booked at that time. Try another time, or send it
                          anyway and we&apos;ll suggest one.
                        </span>
                      </span>
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCalendarOpen(true)}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#F5B83D]/35 bg-[#3A2A08] px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#F5C451] transition-colors hover:border-[#F5C451] hover:bg-[#F5C451] hover:text-[#1A1205]"
                  >
                    <CalendarDays className="h-3.5 w-3.5" /> Check calendar
                  </button>
                </div>

                <div className="mt-9" />
                <SectionLabel index="03" title="Your details" />
                <p className="-mt-2 mb-5 text-[13px] leading-relaxed text-neutral-500">
                  Fill these in, then call or WhatsApp us — we&apos;ll lock in rates &amp; dates.
                </p>

                <div className="space-y-3">
                  <Field
                    id="cart-name"
                    name="name"
                    label="Full name"
                    icon={<User className="h-4 w-4" />}
                    autoComplete="name"
                    value={form.name}
                    onChange={(v) => setForm({ ...form, name: v })}
                  />
                  <Field
                    id="cart-email"
                    name="email"
                    type="email"
                    inputMode="email"
                    label="Email"
                    icon={<Mail className="h-4 w-4" />}
                    autoComplete="email"
                    value={form.email}
                    onChange={(v) => setForm({ ...form, email: v })}
                  />
                  <Field
                    id="cart-city"
                    name="city"
                    label="City"
                    hint="e.g. Udaipur"
                    icon={<MapPin className="h-4 w-4" />}
                    autoComplete="address-level2"
                    value={form.city}
                    onChange={(v) => setForm({ ...form, city: v })}
                  />
                </div>
              </form>

              <button
                type="button"
                onClick={() => {
                  playHoverSound();
                  clearCart();
                  setSentVia(null);
                }}
                className="group mx-auto mt-7 flex items-center gap-2 rounded-full px-4 py-2 font-mono text-[10px] uppercase tracking-[0.22em] text-neutral-600 transition-colors hover:text-[#E1000F]"
              >
                <Trash2 className="h-3 w-3" />
                Clear cart
              </button>
            </div>

            {/* ---------- Footer: always visible ---------- */}
            <footer className="relative border-t border-white/[0.07] bg-[#0C0A0A]/90 px-5 pb-[calc(1.1rem+env(safe-area-inset-bottom))] pt-4 backdrop-blur-xl sm:pl-8 sm:pr-7">
              <AnimatePresence>
                {sentVia && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden"
                  >
                    <p className="mb-3 flex items-start gap-2.5 rounded-xl border border-emerald-400/20 bg-emerald-400/[0.07] px-3.5 py-3 text-xs leading-relaxed text-emerald-200">
                      <span className="mt-px flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-400 text-[#0B0A0A]">
                        <Check className="h-3 w-3" strokeWidth={3} />
                      </span>
                      <span>
                        Details sent to the studio.{" "}
                        {sentVia === "call" && primary
                          ? `If the call didn't start, dial ${primary.display}.`
                          : "Send the WhatsApp message to finish your booking."}
                      </span>
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="mb-3 flex items-center justify-between gap-3">
                <span className="text-[13px] font-medium text-[#EDE6DA]/70">Your booking</span>
                <div className="flex items-center gap-1.5 text-[12px]">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#EDE6DA] px-2.5 py-0.5 font-semibold text-[#0B0A0A]">
                    <Box className="h-3 w-3" />
                    {totalItems} unit{totalItems === 1 ? "" : "s"}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#EDE6DA]/25 px-2.5 py-0.5 font-medium text-[#EDE6DA]">
                    <Clock className="h-3 w-3" />
                    {estimateText === "On request" ? "Rates on request" : `Est. ${estimateText}`}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-[1.25fr_1fr] gap-2.5">
                <button
                  type="submit"
                  form={FORM_ID}
                  name="method"
                  value="call"
                  onMouseEnter={playHoverSound}
                  className="group relative flex items-center justify-center gap-2.5 overflow-hidden rounded-2xl bg-gradient-to-b from-[#F0151F] to-[#B8000C] px-4 py-4 font-mono text-[11.5px] font-bold uppercase tracking-[0.14em] text-white shadow-[0_10px_30px_-8px_rgba(225,0,15,0.65),inset_0_1px_0_rgba(255,255,255,0.25)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_16px_40px_-8px_rgba(225,0,15,0.8),inset_0_1px_0_rgba(255,255,255,0.3)] active:translate-y-0"
                >
                  <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/25 to-transparent transition-transform duration-700 group-hover:translate-x-full" />
                  <Phone className="relative h-4 w-4" />
                  <span className="relative">Call to book</span>
                </button>
                <button
                  type="submit"
                  form={FORM_ID}
                  name="method"
                  value="whatsapp"
                  onMouseEnter={playHoverSound}
                  className="group flex items-center justify-center gap-2.5 rounded-2xl border border-[#25D366]/30 bg-[#25D366]/[0.08] px-4 py-4 font-mono text-[11.5px] font-bold uppercase tracking-[0.14em] text-[#5BE38C] transition-all duration-300 hover:-translate-y-0.5 hover:border-[#25D366] hover:bg-[#25D366] hover:text-[#0B0A0A] active:translate-y-0"
                >
                  <WhatsAppIcon />
                  WhatsApp
                </button>
              </div>
            </footer>
          </>
        )}
      </motion.aside>
      <AvailabilityCalendar open={calendarOpen} onClose={() => setCalendarOpen(false)} />
    </>
  );
}

/* ---------- "01 — Gear" section heading ---------- */
function SectionLabel({ index, title }: { index: string; title: string }) {
  return (
    <div className="mb-4 flex items-center gap-3">
      <span className="font-mono text-[10px] font-semibold tracking-[0.2em] text-[#E1000F]">{index}</span>
      <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.24em] text-neutral-300">{title}</span>
      <span className="h-px flex-1 bg-gradient-to-r from-white/10 to-transparent" />
    </div>
  );
}

/* ---------- Small pill tag: "1 unit", "2 days", "2 kit-days" ---------- */
function Tag({ icon, children, strong = false }: { icon: React.ReactNode; children: React.ReactNode; strong?: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-[3px] text-[11px] font-medium leading-none ${
        strong
          ? "border-[#EDE6DA] bg-[#EDE6DA] font-semibold text-[#0B0A0A]"
          : "border-[#EDE6DA]/[0.12] bg-[#EDE6DA]/[0.04] text-[#EDE6DA]/85"
      }`}
    >
      <span className={strong ? "text-[#0B0A0A]/70" : "text-[#EDE6DA]/45"}>{icon}</span>
      {children}
    </span>
  );
}

/* ---------- Summary stat (compact, centred) ---------- */
function Stat({ label, value, accent = false }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center border-r border-[#EDE6DA]/10 px-2 py-2.5 text-center last:border-r-0">
      <span className="text-[10.5px] font-medium text-[#EDE6DA]/50">{label}</span>
      <span
        className={`mt-0.5 font-display text-[17px] font-bold leading-tight tabular-nums ${accent ? "text-[#E1000F]" : "text-[#EDE6DA]"}`}
      >
        {value}
      </span>
    </div>
  );
}

/* ---------- Floating-label input ---------- */
function Field({
  id,
  name,
  label,
  hint,
  icon,
  value,
  onChange,
  type = "text",
  inputMode,
  autoComplete,
}: {
  id: string;
  name: string;
  label: string;
  hint?: string;
  icon: React.ReactNode;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
  autoComplete?: string;
}) {
  return (
    <div className="group/field relative">
      <input
        id={id}
        name={name}
        type={type}
        required
        inputMode={inputMode}
        autoComplete={autoComplete}
        placeholder=" "
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="peer block h-[58px] w-full rounded-2xl border border-white/[0.08] bg-white/[0.025] pb-2 pl-12 pr-4 pt-6 text-[15px] text-white outline-none transition-all duration-300 placeholder:text-transparent hover:border-white/[0.16] focus:border-[#E1000F]/70 focus:bg-[#E1000F]/[0.035] focus:shadow-[0_0_0_4px_rgba(225,0,15,0.10)] [&:user-invalid]:border-red-500/60"
      />
      <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-neutral-600 transition-colors duration-300 peer-focus:text-[#E1000F] peer-[:not(:placeholder-shown)]:text-neutral-300">
        {icon}
      </span>
      <label
        htmlFor={id}
        className="pointer-events-none absolute left-12 top-[9px] font-mono text-[9.5px] font-semibold uppercase tracking-[0.2em] text-neutral-500 transition-all duration-200 peer-placeholder-shown:top-1/2 peer-placeholder-shown:-translate-y-1/2 peer-placeholder-shown:font-sans peer-placeholder-shown:text-[14.5px] peer-placeholder-shown:font-normal peer-placeholder-shown:normal-case peer-placeholder-shown:tracking-normal peer-placeholder-shown:text-neutral-500 peer-focus:top-[9px] peer-focus:translate-y-0 peer-focus:font-mono peer-focus:text-[9.5px] peer-focus:font-semibold peer-focus:uppercase peer-focus:tracking-[0.2em] peer-focus:text-[#E1000F]"
      >
        {label} <span className="text-[#E1000F]">*</span>
      </label>
      {hint && (
        <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-xs text-neutral-700 opacity-0 transition-opacity duration-200 peer-focus:peer-placeholder-shown:opacity-100">
          {hint}
        </span>
      )}
    </div>
  );
}

/* ---------- − value + ---------- */
function Stepper({
  label,
  value,
  min = 1,
  max,
  onChange,
  itemName,
  icon = false,
}: {
  label: string;
  value: number;
  min?: number;
  max: number;
  onChange: (v: number) => void;
  itemName: string;
  icon?: boolean;
}) {
  const btn =
    "flex h-8 w-8 items-center justify-center rounded-lg text-neutral-400 transition-all hover:bg-white/10 hover:text-white active:scale-90 disabled:pointer-events-none disabled:opacity-25";
  return (
    <div className="flex items-center justify-between rounded-xl border border-[#EDE6DA]/[0.09] bg-black/40 p-1 pl-3">
      <span className="flex items-center gap-1.5 font-mono text-[9.5px] uppercase tracking-[0.2em] text-neutral-500">
        {icon && <Calendar className="h-3 w-3" style={{ color: BONE }} />}
        {label}
      </span>
      <div className="flex items-center">
        <button
          type="button"
          className={btn}
          disabled={value <= min}
          onClick={() => onChange(value - 1)}
          aria-label={`Fewer ${label.toLowerCase()} for ${itemName}`}
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <span className="relative h-5 w-7 overflow-hidden text-center font-mono text-sm font-bold text-[#EDE6DA]" aria-live="polite">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={value}
              initial={{ y: 14, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -14, opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="absolute inset-0 tabular-nums"
            >
              {value}
            </motion.span>
          </AnimatePresence>
        </span>
        <button
          type="button"
          className={btn}
          disabled={value >= max}
          onClick={() => onChange(value + 1)}
          aria-label={`More ${label.toLowerCase()} for ${itemName}`}
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

function WhatsAppIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="h-4 w-4 fill-current">
      <path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.6.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.6-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.08 1.76-.72 2-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35M12.05 21.5h-.01a9.4 9.4 0 0 1-4.8-1.31l-.34-.2-3.56.93.95-3.47-.23-.36a9.4 9.4 0 0 1-1.44-5.01c0-5.2 4.23-9.43 9.44-9.43a9.36 9.36 0 0 1 6.67 2.77 9.37 9.37 0 0 1 2.76 6.67c0 5.2-4.24 9.43-9.44 9.43m8.03-17.46A11.3 11.3 0 0 0 12.04.7C5.78.7.68 5.8.68 12.06c0 2 .52 3.960 1.52 5.68L.6 23.6l5.99-1.57a11.3 11.3 0 0 0 5.44 1.39h.01c6.26 0 11.36-5.1 11.36-11.36 0-3.04-1.18-5.89-3.33-8.03" />
    </svg>
  );
}