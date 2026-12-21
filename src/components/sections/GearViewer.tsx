"use client";

/* =============================================================
 * GEAR VIEWER  (full-screen rental page)
 *
 * Opens when a gear card on the wheel is clicked. It scrolls like
 * a small page of its own:
 *
 *  1. SHOWCASE – the chosen gear floating in 3D inside a dark purple
 *     card, with ← / → arrows on the image to switch gear (plays a
 *     3D turntable transition), its name, specs and rate.
 *  2. CHOOSE YOUR KIT – every piece of gear as a card
 *     (2-column grid on phones, 4 columns on desktop).
 *  3. STUDIO LINE – one small closing line + "Talk to the studio".
 *
 * Scrolling is free (no snapping), so the page never jumps back up.
 *
 * Film-grain noise sits behind the whole page and inside the cards.
 * Only the gear of the clicked category is shown (e.g. Cameras →
 * the 4 cameras). No 01 / 02 numbering anywhere.
 *
 * Specs ("Full frame · 4K 120p") are shown as small white tags.
 *
 * Clicking a kit card opens a detail box (image with ← / → arrows,
 * specs, description, rate, "Rent to cart").
 *
 * "Rent to cart" adds the gear to the rental cart (a pop-up then
 * stays on screen; clicking it opens the cart sidebar).
 * "Directly enquire" opens the studio's phone number(s) to call.
 *
 * Keys: ← / → switch gear, Esc closes the box first, then the page.
 * ============================================================= */

import Image from "next/image";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useSpring,
  type PanInfo,
} from "framer-motion";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, CalendarDays, Check, Phone, ShoppingBag, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSound } from "@/components/fx/SoundProvider";
import { useCart } from "@/context/CartContext";
import DirectEnquireModal from "@/components/sections/DirectEnquireModal";
import { formatRupees, hasPrice, useGearInCategory, type RentalEquipment } from "@/content/ContentProvider";
import { splitSpec } from "../../../shared/spec";
import { dayInfo, nowIst, timeLabel } from "../../../shared/bookings";
import AvailabilityCalendar from "@/components/sections/AvailabilityCalendar";
import { useAvailability } from "@/lib/availability";
import { lockScroll } from "@/lib/scroll-lock";

const EASE = [0.22, 1, 0.36, 1] as const;

/* ---------- Theme colours (gear viewer only) ----------
   Backgrounds / soft gradients: dark purple.
   Buttons + links stay on the brand red (#E1000F), cream (#EDE6DA)
   for the call button — same as the rest of the site. */
// The big showcase card + the detail box
const PANEL_BG =
  "radial-gradient(ellipse 50% 55% at 50% 45%, rgba(167,139,250,0.11), transparent 70%), linear-gradient(180deg, #1D1529 0%, #16101F 55%, #100B16 100%)";
// The kit cards
const CARD_BG = "linear-gradient(180deg, #1A1322 0%, #120D18 100%)";
// The image area inside cards / detail box
const ART_BG =
  "radial-gradient(ellipse 60% 55% at 50% 50%, rgba(167,139,250,0.14), transparent 70%), linear-gradient(180deg, #241A31 0%, #18121F 100%)";

/** "Full frame · 4K 120p" (or "Full frame . 4K 120p", "Full frame | 4K 120p") → ["Full frame", "4K 120p"] */
const specParts = splitSpec;

/** Heading shown above the grid for each category */
const CATEGORY_LABEL: Record<string, string> = {
  cameras: "Cameras",
  lenses: "Lenses",
  lighting: "Lights",
  tripods: "Tripods",
  grip: "Grip",
};

interface GearViewerProps {
  /** Category to show (e.g. "cameras"); only its gear is listed */
  category: string | null;
  /** Index inside that category; null = closed */
  index: number | null;
  onIndexChange: (index: number) => void;
  onClose: () => void;
  /** Opens the rental request form (kit name, or null for a general enquiry) */
  onRequest: (kitName: string | null) => void;
}

export default function GearViewer({ category, index, onIndexChange, onClose, onRequest }: GearViewerProps) {
  // Live list from the database (hidden items are already left out)
  const items = useGearInCategory(category);
  const open = index !== null && items.length > 0;
  return (
    <AnimatePresence>
      {open && (
        <ViewerPage
          key="gear-viewer"
          items={items}
          label={CATEGORY_LABEL[category ?? ""] ?? "Gear"}
          index={Math.min(index, items.length - 1)}
          onIndexChange={onIndexChange}
          onClose={onClose}
          onRequest={onRequest}
        />
      )}
    </AnimatePresence>
  );
}

function ViewerPage({
  items,
  label,
  index,
  onIndexChange,
  onClose,
  onRequest,
}: {
  items: RentalEquipment[];
  label: string;
  index: number;
  onIndexChange: (index: number) => void;
  onClose: () => void;
  onRequest: (kitName: string | null) => void;
}) {
  const { playHoverSound, playShutterSound } = useSound();
  const scrollRef = useRef<HTMLDivElement>(null);
  const kitRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  const total = items.length;
  const wrap = useCallback((n: number) => (n + total) % total, [total]);
  const gear = items[index]!;
  // +1 = moving forward, -1 = moving back (sets the transition direction)
  const [dir, setDir] = useState(1);
  // Detail box opened from the "Choose your kit" grid (null = closed)
  const [boxIndex, setBoxIndex] = useState<number | null>(null);
  // Gear shown in the "Directly enquire" call box (null = closed)
  const [enquireGear, setEnquireGear] = useState<RentalEquipment | null>(null);
  // Availability calendar popup (opened for one gear item)
  const [calendarGear, setCalendarGear] = useState<string | null>(null);

  const go = useCallback(
    (target: number, direction?: number) => {
      const t = wrap(target);
      if (t === index) return;
      setDir(direction ?? (t > index ? 1 : -1));
      playShutterSound();
      onIndexChange(t);
    },
    [index, onIndexChange, playShutterSound, wrap],
  );
  const step = useCallback((s: number) => go(index + s, s), [go, index]);

  /* ---------- Lock page scroll, preload images ---------- */
  useEffect(() => {
    const unlock = lockScroll();
    closeRef.current?.focus({ preventScroll: true });
    items.forEach((g) => {
      const img = new window.Image();
      img.src = g.image;
    });
    return unlock;
  }, [items]);

  /* ---------- Keys: Esc closes the box first, ← / → switch gear ---------- */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (enquireGear) return; // the call box handles its own keys
      if (e.key === "Escape") {
        if (boxIndex !== null) setBoxIndex(null);
        else onClose();
      } else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        const s = e.key === "ArrowRight" ? 1 : -1;
        if (boxIndex !== null) {
          playShutterSound();
          setBoxIndex(wrap(boxIndex + s));
        } else step(s);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [boxIndex, enquireGear, onClose, step, playShutterSound, wrap]);

  const ask = (kit: string | null) => {
    playShutterSound();
    onRequest(kit);
  };

  const browse = () => kitRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });

  const jumpTo = (id: string) => {
    onClose();
    window.setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" }), 350);
  };

  return (
    <motion.div
      ref={scrollRef}
      role="dialog"
      aria-modal="true"
      aria-label={`${gear.name} rental details`}
      className="fixed inset-0 z-[200] overflow-y-auto overflow-x-hidden overscroll-contain bg-[#0C0910] text-white"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.35 }}
    >
      {/* ---------- Page background: dark + film-grain noise behind everything ---------- */}
      <div aria-hidden className="pointer-events-none fixed inset-0 z-0">
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(60vw 50vh at 50% 0%, rgba(124,58,237,0.10), transparent 70%), radial-gradient(50vw 40vh at 90% 100%, rgba(76,29,149,0.14), transparent 70%)",
          }}
        />
        <div className="bg-grain absolute inset-0 opacity-50" style={{ backgroundColor: "transparent" }} />
      </div>

      {/* Close button stays in the corner while you scroll */}
      <button
        ref={closeRef}
        type="button"
        onClick={onClose}
        aria-label="Close gear viewer"
        className="fixed right-4 top-4 z-[205] flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/60 transition-colors hover:border-[#EDE6DA] hover:bg-[#EDE6DA] hover:text-[#0B0A0A] md:right-9 md:top-9"
      >
        <X size={18} />
      </button>

      {/* ======================= 1. SHOWCASE ======================= */}
      <motion.section
        className="relative z-10 flex min-h-svh flex-col overflow-hidden shadow-[0_40px_100px_-40px_rgba(0,0,0,0.9)] md:m-5 md:min-h-[calc(100svh-2.5rem)] md:rounded-[28px] md:border md:border-[#A78BFA]/15"
        style={{ background: PANEL_BG }}
        initial={{ opacity: 0, scale: 0.96, y: 24 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.55, ease: EASE }}
      >
        {/* Grain inside the card */}
        <div aria-hidden className="bg-grain pointer-events-none absolute inset-0 opacity-30" style={{ backgroundColor: "transparent" }} />
        {/* Thin light line along the top edge */}
        <div aria-hidden className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-[#C4B5FD]/30 to-transparent" />

        {/* Header: only the rental enquiry link (right) */}
        <header className="relative z-20 flex h-14 items-center justify-end px-5 pr-16 md:h-auto md:px-12 md:pr-24 md:pt-7">
          <button
            type="button"
            onClick={() => ask(gear.name)}
            onMouseEnter={playHoverSound}
            className="hidden items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-white/80 transition-colors hover:text-white md:flex"
          >
            Rental enquiry <ArrowUpRight size={14} />
          </button>
        </header>

        {/* Main */}
        <div className="relative grid flex-1 grid-cols-1 items-center gap-6 px-5 pb-10 pt-2 md:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_minmax(0,1fr)] md:gap-10 md:px-12 md:pb-14">
          {/* LEFT: title + description */}
          <div className="order-2 md:order-1">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={gear.id}
                initial="hidden"
                animate="show"
                exit="leave"
                variants={{ hidden: {}, show: { transition: { staggerChildren: 0.06 } }, leave: {} }}
              >
                {/* Gear name — each word rises from behind a mask */}
                <h2 className="font-display text-[clamp(2.72rem,5.44vw,5.95rem)] leading-[0.95]">
                  {gear.name.split(" ").map((word) => (
                    <span key={word} className="mr-[0.22em] inline-block overflow-hidden pb-[0.04em] align-bottom">
                      <motion.span variants={wordRise} className="inline-block">
                        {word}
                      </motion.span>
                    </span>
                  ))}
                </h2>

                <motion.p
                  variants={fadeUp}
                  className="mt-4 max-w-sm text-sm leading-relaxed text-white/75 md:text-[15px]"
                >
                  {gear.description}
                </motion.p>

                <motion.div variants={fadeUp} className="mt-5">
                  <SpecTags spec={gear.shortSpec} />
                </motion.div>
              </motion.div>
            </AnimatePresence>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={browse}
                onMouseEnter={playHoverSound}
                className="hidden items-center gap-2 rounded-full border border-white/20 bg-white/[0.04] px-5 py-3.5 font-mono text-[11px] font-bold uppercase tracking-widest text-white/85 backdrop-blur-sm transition-colors hover:border-[#EDE6DA] hover:bg-[#EDE6DA] hover:text-[#0B0A0A] md:inline-flex"
              >
                Browse the gear <ArrowDown size={15} />
              </button>
            </div>
          </div>

          {/* CENTRE: 3D gear */}
          <div className="order-1 md:order-2">
            <GearStage gear={gear} dir={dir} onSwipe={step} />
            <ProgressDashes items={items} active={index} onPick={(i) => go(i)} />
          </div>

          {/* RIGHT: rate + buttons */}
          <aside
            className="order-3 rounded-[22px] border border-[#A78BFA]/15 bg-[#0F0A16]/50 p-5 md:p-6"
            aria-label={`${gear.name} rental details`}
          >
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-white/60">Rental rate</p>
            <PriceTag gear={gear} />

            <div className="my-6 h-px bg-white/10" />

            <button
              type="button"
              onClick={() => {
                playShutterSound();
                setEnquireGear(gear);
              }}
              onMouseEnter={playHoverSound}
              className="flex w-full items-center justify-between rounded-full bg-[#EDE6DA] px-6 py-3.5 text-sm font-semibold text-black transition-colors hover:bg-white"
            >
              <span className="flex items-center gap-2.5">
                <Phone size={16} /> Directly enquire
              </span>
              <ArrowUpRight size={16} />
            </button>
            {/* "Rent to cart" sits under "Directly enquire" (phones and desktop) */}
            <RentButton
              gear={gear}
              className="mt-3 flex w-full items-center justify-between rounded-full bg-[#E1000F] px-6 py-3.5 font-mono text-[11px] font-bold uppercase tracking-widest transition-colors hover:bg-red-700"
            />
            <Availability gear={gear} onOpen={() => setCalendarGear(gear.id)} />
          </aside>
        </div>
      </motion.section>

      {/* ======================= 2. CHOOSE YOUR KIT ======================= */}
      <section
        ref={kitRef}
        className="relative z-10 scroll-mt-6 px-5 pb-10 pt-16 md:mx-5 md:px-12 md:pb-12 md:pt-20"
      >
        <div className="mb-8 flex flex-col gap-5 md:mb-10 md:flex-row md:items-end md:justify-between">
          <div>
            <h2 className="font-display text-[clamp(2.55rem,5.95vw,5.1rem)] leading-[0.9]">
              Choose your kit.
            </h2>
            <p className="mt-2 max-w-xl text-sm text-white/70 md:text-base">
              All {total} {label.toLowerCase()} available to rent for your next production.
            </p>
          </div>
          <button
            type="button"
            onClick={() => ask(null)}
            onMouseEnter={playHoverSound}
            className="flex items-center gap-2 self-start font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-white/80 transition-colors hover:text-[#E1000F] md:self-auto"
          >
            Need a complete package? <ArrowUpRight size={14} />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 lg:gap-5">
          {items.map((g, i) => (
            <KitCard
              key={g.id}
              gear={g}
              i={i}
              root={scrollRef}
              onOpen={() => {
                playShutterSound();
                setBoxIndex(i);
              }}
            />
          ))}
        </div>
      </section>

      {/* ======================= 3. STUDIO LINE (small) ======================= */}
      <section className="relative z-10 mx-5 mb-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 py-4 md:mx-[4.25rem] md:mb-8">
        <p className="text-sm text-white/60">
          From the first setup to the <span className="text-[#E1000F]">final frame.</span>
        </p>
        <button
          type="button"
          onClick={() => jumpTo("contact")}
          onMouseEnter={playHoverSound}
          className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-white/80 transition-colors hover:text-[#E1000F]"
        >
          Talk to the studio <ArrowUpRight size={13} />
        </button>
      </section>

      {/* ======================= DETAIL BOX ======================= */}
      <AnimatePresence>
        {boxIndex !== null && (
          <DetailBox
            key="detail-box"
            items={items}
            index={boxIndex}
            onIndexChange={(i) => {
              playShutterSound();
              setBoxIndex(wrap(i));
            }}
            onClose={() => setBoxIndex(null)}
            onEnquire={(g) => {
              playShutterSound();
              setEnquireGear(g);
            }}
          />
        )}
      </AnimatePresence>

      {/* Phones: room so the cart pop-up never covers the last button */}
      <div aria-hidden className="h-24 md:hidden" />

      {/* ======================= DIRECTLY ENQUIRE (call box) ======================= */}
      <DirectEnquireModal gear={enquireGear} onClose={() => setEnquireGear(null)} />
      <AvailabilityCalendar open={calendarGear !== null} initialGearId={calendarGear} onClose={() => setCalendarGear(null)} />
    </motion.div>
  );
}

/* ---------------------------------------------------------
 * Kit card in the "Choose your kit" grid
 * (compact on phones: square image, name, type + Enquire)
 * --------------------------------------------------------- */
function KitCard({
  gear,
  i,
  root,
  onOpen,
}: {
  gear: RentalEquipment;
  i: number;
  root: React.RefObject<HTMLDivElement | null>;
  onOpen: () => void;
}) {
  const { playHoverSound } = useSound();
  return (
    <motion.button
      type="button"
      onClick={onOpen}
      onMouseEnter={playHoverSound}
      aria-label={`Open ${gear.name} details`}
      initial={{ opacity: 0, y: 40 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ root, once: true, amount: 0.25 }}
      transition={{ duration: 0.6, delay: i * 0.08, ease: EASE }}
      whileHover={{ y: -6 }}
      style={{ background: CARD_BG }}
      className="group relative flex flex-col overflow-hidden rounded-2xl border border-[#A78BFA]/12 p-1.5 text-left sm:rounded-[22px] sm:p-2.5 shadow-[0_24px_60px_-30px_rgba(0,0,0,0.9)] transition-colors hover:border-[#A78BFA]/45"
    >
      {/* grain */}
      <span aria-hidden className="bg-grain pointer-events-none absolute inset-0 opacity-20" style={{ backgroundColor: "transparent" }} />
      <span
        className="relative block aspect-square overflow-hidden rounded-xl border border-white/[0.06] sm:aspect-[4/3] sm:rounded-2xl"
        style={{ background: ART_BG }}
      >
        <Image
          src={gear.image}
          alt=""
          fill
          sizes="(min-width: 1024px) 25vw, 50vw"
          className="object-contain p-3 sm:p-5 transition-transform duration-500 group-hover:scale-[1.06]"
        />
      </span>
      {/* spec tags: hidden on phones to keep the 2-column grid tidy */}
      <span className="relative hidden items-center justify-between gap-2 px-2 pt-4 sm:flex">
        <SpecTags spec={gear.shortSpec} small />
        <ArrowUpRight size={15} className="shrink-0 text-white/50 transition-all group-hover:text-[#E1000F] group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
      </span>
      <span className="relative px-1.5 pt-2.5 font-display text-lg leading-tight sm:px-2 sm:pt-2 sm:text-3xl">{gear.name}</span>
      <span className="relative mx-1.5 mb-1 mt-2 flex items-center justify-between gap-2 border-t border-white/10 pt-2 text-[11px] font-medium text-white/60 sm:mx-2 sm:mt-3 sm:pt-3 sm:text-xs">
        <span className="truncate">{gear.family}</span>
        <span className="shrink-0 whitespace-nowrap font-display text-[13px] font-bold text-white sm:text-[15px]">
          {hasPrice(gear) ? (
            <>
              {formatRupees(gear.pricePerDay)}
              <span className="ml-0.5 font-medium text-white/60">/day</span>
            </>
          ) : (
            "Enquire"
          )}
        </span>
      </span>
    </motion.button>
  );
}

/* ---------------------------------------------------------
 * Detail box (opens from a kit card)
 * --------------------------------------------------------- */
function DetailBox({
  items,
  index,
  onIndexChange,
  onClose,
  onEnquire,
}: {
  items: RentalEquipment[];
  index: number;
  onIndexChange: (i: number) => void;
  onClose: () => void;
  onEnquire: (gear: RentalEquipment) => void;
}) {
  const { playHoverSound } = useSound();
  const gear = items[index]!;

  return (
    <motion.div
      className="fixed inset-0 z-[210] flex items-end justify-center md:items-center md:p-8"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25 }}
    >
      {/* Backdrop: click outside to close */}
      <button type="button" aria-label="Close details" onClick={onClose} className="absolute inset-0 bg-[#07050A]/80 backdrop-blur-sm" />

      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={`${gear.name} details`}
        style={{ background: PANEL_BG }}
        className="relative max-h-[92svh] w-full max-w-5xl overflow-y-auto rounded-t-[24px] border border-[#A78BFA]/15 p-3 shadow-[0_30px_90px_-20px_rgba(0,0,0,0.95)] md:rounded-[24px] md:p-4"
        initial={{ y: 40, scale: 0.97, opacity: 0 }}
        animate={{ y: 0, scale: 1, opacity: 1 }}
        exit={{ y: 30, scale: 0.98, opacity: 0 }}
        transition={{ duration: 0.45, ease: EASE }}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-4 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-black/50 transition-colors hover:border-[#EDE6DA] hover:bg-[#EDE6DA] hover:text-[#0B0A0A]"
        >
          <X size={16} />
        </button>

        {/* grain */}
        <div aria-hidden className="bg-grain pointer-events-none absolute inset-0 opacity-25" style={{ backgroundColor: "transparent" }} />

        <div className="relative grid gap-5 md:grid-cols-[1.05fr_1fr] md:gap-8">
          {/* Art: arrows on the left / right of the image switch gear */}
          <div
            className="relative aspect-[4/3] overflow-hidden rounded-[18px] border border-white/[0.06]"
            style={{ background: ART_BG }}
          >
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div
                key={gear.id}
                className="absolute inset-0"
                initial={{ opacity: 0, scale: 0.9, x: 30 }}
                animate={{ opacity: 1, scale: 1, x: 0 }}
                exit={{ opacity: 0, scale: 0.92, x: -30 }}
                transition={{ duration: 0.5, ease: EASE }}
              >
                <Image src={gear.image} alt={gear.name} fill sizes="(min-width: 768px) 50vw, 100vw" className="object-contain p-6 md:p-8" />
              </motion.div>
            </AnimatePresence>
            <ImageArrows onPrev={() => onIndexChange(index - 1)} onNext={() => onIndexChange(index + 1)} small />
            <span className="absolute inset-x-0 bottom-3 flex justify-center">
              <SpecTags spec={gear.shortSpec} small />
            </span>
          </div>

          {/* Copy */}
          <div className="flex flex-col justify-center px-2 pb-3 md:px-0 md:pb-0 md:pr-6">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={gear.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.3 }}
              >
                <h3 className="pr-12 font-display text-[2.6rem] leading-[0.9] md:text-5xl">{gear.name}</h3>
                <p className="mt-3 text-sm leading-relaxed text-white/75">{gear.description}</p>
              </motion.div>
            </AnimatePresence>

            <div className="mt-6 flex items-center justify-between border-y border-white/10 py-4">
              <span className="text-sm text-white/65">Rental rate</span>
              <span className="font-display text-3xl">
                {hasPrice(gear) ? (
                  <>
                    {formatRupees(gear.pricePerDay)}
                    <span className="ml-1.5 font-sans text-sm text-white/60">/ day</span>
                  </>
                ) : (
                  "On request"
                )}
              </span>
            </div>
            <HourlyRate gear={gear} compact />
            <p className="mt-3 text-xs text-white/55">
              {hasPrice(gear) ? "Per day. Dates confirmed by enquiry." : "Dates and rates confirmed by enquiry."}
            </p>

            <RentButton
              gear={gear}
              className="mt-6 flex w-full items-center justify-between rounded-full bg-[#E1000F] px-6 py-3.5 font-mono text-[11px] font-bold uppercase tracking-widest transition-colors hover:bg-red-700"
            />

            <button
              type="button"
              onClick={() => onEnquire(gear)}
              onMouseEnter={playHoverSound}
              className="mt-3 flex w-full items-center justify-between rounded-full bg-[#EDE6DA] px-6 py-3.5 text-sm font-semibold text-black transition-colors hover:bg-white"
            >
              <span className="flex items-center gap-2.5">
                <Phone size={16} /> Directly enquire
              </span>
              <ArrowUpRight size={16} />
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

/* ---------------------------------------------------------
 * The 3D stage: gear tilts with the mouse, floats gently and
 * turns like a turntable when switching (direction-aware).
 * --------------------------------------------------------- */
function GearStage({
  gear,
  dir,
  onSwipe,
}: {
  gear: RentalEquipment;
  dir: number;
  onSwipe: (step: number) => void;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const rx = useMotionValue(0);
  const ry = useMotionValue(0);
  const tiltX = useSpring(rx, { stiffness: 120, damping: 16 });
  const tiltY = useSpring(ry, { stiffness: 120, damping: 16 });

  const onMove = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    const r = stageRef.current?.getBoundingClientRect();
    if (!r) return;
    ry.set(((e.clientX - r.left) / r.width - 0.5) * 22);
    rx.set(-((e.clientY - r.top) / r.height - 0.5) * 14);
  };
  const reset = () => {
    rx.set(0);
    ry.set(0);
  };
  const onPanEnd = (_: PointerEvent, info: PanInfo) => {
    if (Math.abs(info.offset.x) > 50) onSwipe(info.offset.x < 0 ? 1 : -1);
  };

  return (
    <motion.div
      ref={stageRef}
      onPointerMove={onMove}
      onPointerLeave={reset}
      onPanEnd={onPanEnd}
      className="relative mx-auto aspect-[4/3] w-full max-w-[760px] select-none"
      style={{ perspective: 1400, touchAction: "pan-y" }}
    >
      {/* Soft purple glow + floor shadow */}
      <div className="pointer-events-none absolute inset-[10%] rounded-full bg-[radial-gradient(circle,rgba(139,92,246,0.14),transparent_65%)]" />
      <div className="pointer-events-none absolute bottom-[7%] left-1/2 h-[9%] w-[58%] -translate-x-1/2 rounded-[50%] bg-[radial-gradient(ellipse,rgba(0,0,0,0.85),transparent_70%)]" />

      {/* Tilt layer (mouse) */}
      <motion.div className="absolute inset-0" style={{ rotateX: tiltX, rotateY: tiltY, transformStyle: "preserve-3d" }}>
        <AnimatePresence initial={false} custom={dir}>
          <motion.div
            key={gear.id}
            custom={dir}
            variants={turntable}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.8, ease: EASE }}
            className="absolute inset-[6%] will-change-transform"
          >
            {/* Idle float (GPU-only CSS animation) */}
            <div
              className="arc-float relative h-full w-full"
              style={{ "--float-y": "-10px", "--float-tilt": "0.6deg", animationDuration: "5s" } as React.CSSProperties}
            >
              <Image
                src={gear.image}
                alt={`${gear.name}, available for rental enquiry`}
                fill
                priority
                draggable={false}
                sizes="(min-width: 768px) 50vw, 90vw"
                className="object-contain"
              />
            </div>
          </motion.div>
        </AnimatePresence>
      </motion.div>

      {/* ← / → on the left and right of the image */}
      <ImageArrows onPrev={() => onSwipe(-1)} onNext={() => onSwipe(1)} />
    </motion.div>
  );
}

/* ---------- Thin dashes under the stage: where you are in the rack (no numbers) ---------- */
function ProgressDashes({
  items,
  active,
  onPick,
}: {
  items: RentalEquipment[];
  active: number;
  onPick: (i: number) => void;
}) {
  const { playHoverSound } = useSound();
  return (
    <div className="mt-4 flex items-center justify-center gap-2" role="group" aria-label="Switch equipment">
      {items.map((g, i) => (
        <button
          key={g.id}
          type="button"
          onClick={() => i !== active && onPick(i)}
          onMouseEnter={playHoverSound}
          aria-label={`Show ${g.name}`}
          aria-pressed={i === active}
          className="group flex h-6 items-center"
        >
          <span
            className={`block h-[3px] rounded-full transition-all duration-500 ${
              i === active ? "w-10 bg-[#E1000F] shadow-[0_0_12px_rgba(225,0,15,0.6)]" : "w-5 bg-white/25 group-hover:bg-white/60"
            }`}
          />
        </button>
      ))}
    </div>
  );
}

/* ---------- Specs as small white tags: [FULL FRAME] [4K 120P] ---------- */
function SpecTags({ spec, small }: { spec: string; small?: boolean }) {
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {specParts(spec).map((part) => (
        <span
          key={part}
          className={`rounded-full border border-white/15 bg-white/[0.07] font-sans font-semibold uppercase text-white/90 backdrop-blur-sm ${
            small ? "px-2.5 py-1 text-[10px] tracking-[0.08em]" : "px-3.5 py-1.5 text-[11px] tracking-[0.1em] md:text-xs"
          }`}
        >
          {part}
        </span>
      ))}
    </span>
  );
}

/* ---------- Rate in the side panel: "₹2,500 / day", or "On request" when no price is set ---------- */
function PriceTag({ gear }: { gear: RentalEquipment }) {
  if (!hasPrice(gear)) {
    return (
      <>
        <p className="mt-1 font-display text-4xl md:text-[2.6rem]">On request</p>
        <HourlyRate gear={gear} />
        <p className="mt-1 text-sm text-white/65">Ask us for current dates and rates.</p>
      </>
    );
  }
  return (
    <>
      <p className="mt-1 flex items-baseline gap-2" aria-label={`${formatRupees(gear.pricePerDay)} per day`}>
        <span className="font-display text-4xl md:text-[2.6rem]">{formatRupees(gear.pricePerDay)}</span>
        <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-white/60">/ day</span>
      </p>
      <HourlyRate gear={gear} />
      <p className="mt-1 text-sm text-white/65">Ask us to confirm your dates.</p>
    </>
  );
}

/* "or ₹500 / hour · min 2 hours" (only when the gear is rented by the hour) */
function HourlyRate({ gear, compact }: { gear: RentalEquipment; compact?: boolean }) {
  if (gear.pricePerHour <= 0) return null;
  return (
    <p className={`flex flex-wrap items-baseline gap-x-2 gap-y-1 ${compact ? "mt-1 text-xs" : "mt-2 text-sm"} text-[#EDE6DA]`}>
      <span>
        or <strong className="font-semibold">{formatRupees(gear.pricePerHour)}</strong>
        <span className="text-white/60"> / hour</span>
      </span>
      <span className="rounded-full border border-[#EDE6DA]/25 px-2 py-px font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#EDE6DA]/80">
        Min {gear.minHours} hours
      </span>
    </p>
  );
}

/* ---------- ← / → arrows sitting on the left and right of an image ---------- */
function ImageArrows({ onPrev, onNext, small }: { onPrev: () => void; onNext: () => void; small?: boolean }) {
  const { playHoverSound } = useSound();
  const base = `absolute top-1/2 z-20 flex -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-black/35 text-white shadow-[0_10px_30px_-10px_rgba(0,0,0,0.8)] backdrop-blur-md transition-all duration-300 hover:scale-105 hover:border-[#EDE6DA] hover:bg-[#EDE6DA] hover:text-[#0B0A0A] ${
    small ? "h-10 w-10" : "h-11 w-11 md:h-12 md:w-12"
  }`;
  return (
    <>
      <button
        type="button"
        aria-label="Previous gear"
        onClick={onPrev}
        onMouseEnter={playHoverSound}
        onPointerDown={(e) => e.stopPropagation()}
        className={`${base} ${small ? "left-3" : "left-0 md:left-1"}`}
      >
        <ArrowLeft size={small ? 16 : 18} />
      </button>
      <button
        type="button"
        aria-label="Next gear"
        onClick={onNext}
        onMouseEnter={playHoverSound}
        onPointerDown={(e) => e.stopPropagation()}
        className={`${base} ${small ? "right-3" : "right-0 md:right-1"}`}
      >
        <ArrowRight size={small ? 16 : 18} />
      </button>
    </>
  );
}

/* Today's status for this gear + "Check availability" (opens the calendar) */
function Availability({ gear, onOpen }: { gear: RentalEquipment; onOpen: () => void }) {
  const { playHoverSound } = useSound();
  const today = nowIst().slice(0, 10);
  const availability = useAvailability(today, today);
  const info = dayInfo(
    availability.reservations.filter((r) => r.gearId === gear.id),
    gear.quantity,
    today,
  );
  const text =
    availability.status !== "ready"
      ? "Availability confirmed by enquiry"
      : info.state === "free"
        ? "Available today"
        : info.state === "full"
          ? "Booked today"
          : `Booked today ${info.ranges.map((r) => `${timeLabel(r.from)}–${timeLabel(r.to)}`).join(", ")}`;
  const dot = availability.status !== "ready" ? "bg-[#E1000F]" : info.state === "free" ? "bg-emerald-400" : info.state === "full" ? "bg-[#E1000F]" : "bg-amber-400";

  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <p className="flex items-center gap-2 text-xs text-white/70">
        <span className="relative flex h-2 w-2">
          <span className={`absolute inset-0 animate-ping rounded-full opacity-60 ${dot}`} />
          <span className={`relative h-2 w-2 rounded-full ${dot}`} />
        </span>
        {text}
      </p>
      <button
        type="button"
        onClick={onOpen}
        onMouseEnter={playHoverSound}
        className="inline-flex items-center gap-2 rounded-full border border-[#F5B83D]/35 bg-[#3A2A08] px-4 py-2 font-mono text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#F5C451] shadow-[inset_0_1px_0_rgba(255,214,120,0.08)] transition-colors hover:border-[#F5C451] hover:bg-[#F5C451] hover:text-[#1A1205]"
      >
        <CalendarDays size={14} /> Check availability
      </button>
    </div>
  );
}

/* ---------- Motion variants ---------- */
const fadeUp = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: EASE } },
  leave: { opacity: 0, y: -10, transition: { duration: 0.25 } },
};

const wordRise = {
  hidden: { y: "110%" },
  show: { y: "0%", transition: { duration: 0.65, ease: EASE } },
  leave: { y: "-110%", transition: { duration: 0.3, ease: EASE } },
};

// 3D turntable: new gear swings in from the side it's coming from
const turntable = {
  enter: (d: number) => ({ x: `${d * 55}%`, rotateY: d * -55, scale: 0.72, opacity: 0 }),
  center: { x: "0%", rotateY: 0, scale: 1, opacity: 1 },
  exit: (d: number) => ({ x: `${d * -55}%`, rotateY: d * 55, scale: 0.72, opacity: 0 }),
};

/* ---------------------------------------------------------
 * "Rent to cart" button: adds the gear, briefly shows "Added"
 * --------------------------------------------------------- */
function RentButton({ gear, className }: { gear: RentalEquipment; className: string }) {
  const { addToCart } = useCart();
  const { playHoverSound, playShutterSound } = useSound();
  const [added, setAdded] = useState(false);

  useEffect(() => {
    if (!added) return;
    const t = window.setTimeout(() => setAdded(false), 1500);
    return () => window.clearTimeout(t);
  }, [added]);

  return (
    <button
      type="button"
      onClick={() => {
        playShutterSound();
        addToCart(gear);
        setAdded(true);
      }}
      onMouseEnter={playHoverSound}
      aria-label={`Rent ${gear.name}: add to cart`}
      className={className}
    >
      <span className="flex items-center gap-2.5">
        {added ? <Check size={16} strokeWidth={3} /> : <ShoppingBag size={16} />}
        {added ? "Added to cart" : "Rent to cart"}
      </span>
      <ArrowRight size={16} />
    </button>
  );
}