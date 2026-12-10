"use client";

/* =============================================================
 * GEAR VIEWER  (full-screen rental page)
 *
 * Opens when a gear card on the wheel is clicked. It scrolls like
 * a small page of its own:
 *
 *  1. SHOWCASE – the chosen gear floating in 3D, its name as the
 *     title, rate + kit picker, "next in the rack". Switching gear
 *     plays a 3D turntable transition.
 *  2. CHOOSE YOUR KIT – every piece of gear as a card.
 *  3. STUDIO BAND – "From the first setup to the final frame."
 *
 * Only the gear of the clicked category is shown (e.g. Cameras →
 * the 4 cameras, numbered 01–04).
 *
 * Clicking a kit card opens a detail box (image, description, rate,
 * number picker, arrows, "Rent to cart").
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
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, Camera, Check, Phone, ShoppingBag, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSound } from "@/components/fx/SoundProvider";
import { useCart } from "@/context/CartContext";
import DirectEnquireModal from "@/components/sections/DirectEnquireModal";
import { rentalEquipment, type RentalEquipment } from "@/lib/rental-equipment";
import { lockScroll } from "@/lib/scroll-lock";

const EASE = [0.22, 1, 0.36, 1] as const;
const pad = (n: number) => String(n).padStart(2, "0");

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
  const items = rentalEquipment.filter((g) => g.category === category);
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
  const next = items[wrap(index + 1)]!;
  // +1 = moving forward, -1 = moving back (sets the transition direction)
  const [dir, setDir] = useState(1);
  // Detail box opened from the "Choose your kit" grid (null = closed)
  const [boxIndex, setBoxIndex] = useState<number | null>(null);
  // Gear shown in the "Directly enquire" call box (null = closed)
  const [enquireGear, setEnquireGear] = useState<RentalEquipment | null>(null);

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
      className="fixed inset-0 z-[200] overflow-y-auto overflow-x-hidden overscroll-contain bg-[#050505] text-white"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.35 }}
    >
      {/* Close button stays in the corner while you scroll */}
      <button
        ref={closeRef}
        type="button"
        onClick={onClose}
        aria-label="Close gear viewer"
        className="fixed right-4 top-4 z-[205] flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/60 transition-colors hover:border-[#E50914] hover:bg-[#E50914] md:right-9 md:top-9"
      >
        <X size={18} />
      </button>

      {/* ======================= 1. SHOWCASE ======================= */}
      <motion.section
        className="relative flex min-h-svh flex-col md:m-5 md:min-h-[calc(100svh-2.5rem)] md:overflow-hidden md:rounded-[28px] md:border md:border-white/10"
        style={{
          background:
            "radial-gradient(ellipse 60% 55% at 50% 52%, rgba(229,9,20,0.16), transparent 70%), linear-gradient(180deg, #120a0b 0%, #0A0A0A 55%, #070707 100%)",
        }}
        initial={{ opacity: 0, scale: 0.96, y: 24 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.55, ease: EASE }}
      >
        {/* Header */}
        <header className="relative z-20 flex items-center justify-between gap-4 px-5 pt-5 pr-16 md:px-9 md:pr-24 md:pt-7">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 text-[#E50914]">
              <Camera size={16} />
            </span>
            <span className="font-display text-lg tracking-[0.12em]">
              ONSET<span className="text-[#E50914]"> / </span>PRODUCTION
            </span>
          </div>

          <nav
            aria-label="Viewer navigation"
            className="hidden items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] p-1 md:flex"
          >
            <button
              type="button"
              onClick={browse}
              className="rounded-full bg-white px-4 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-black"
            >
              Gear
            </button>
            <button
              type="button"
              onClick={() => jumpTo("calculator")}
              className="rounded-full px-4 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-white/70 transition-colors hover:text-white"
            >
              Rates
            </button>
            <button
              type="button"
              onClick={() => jumpTo("contact")}
              className="rounded-full px-4 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-white/70 transition-colors hover:text-white"
            >
              Contact
            </button>
          </nav>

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
        <div className="relative grid flex-1 grid-cols-1 items-center gap-6 px-5 pb-6 pt-2 md:grid-cols-[minmax(0,1fr)_minmax(0,1.55fr)_minmax(0,0.95fr)] md:gap-8 md:px-9 md:pb-0">
          {/* LEFT: title + description */}
          <div className="order-2 md:order-1">
            <div className="mb-6 hidden gap-3 md:flex">
              <ArrowButton label="Previous gear" onClick={() => step(-1)}>
                <ArrowLeft size={18} />
              </ArrowButton>
              <ArrowButton label="Next gear" onClick={() => step(1)}>
                <ArrowRight size={18} />
              </ArrowButton>
            </div>

            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={gear.id}
                initial="hidden"
                animate="show"
                exit="leave"
                variants={{ hidden: {}, show: { transition: { staggerChildren: 0.06 } }, leave: {} }}
              >
                <motion.p
                  variants={fadeUp}
                  className="font-mono text-[11px] font-semibold uppercase tracking-[0.22em] text-[#E50914] md:text-xs"
                >
                  {pad(index + 1)} / {pad(total)} <span className="text-white/40">·</span> {gear.family}
                </motion.p>

                {/* Gear name — each word rises from behind a mask */}
                <h2 className="mt-3 font-display text-[clamp(3.2rem,6.4vw,7rem)] uppercase leading-[0.88] tracking-wide">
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
                  className="mt-4 max-w-sm text-sm font-light leading-relaxed text-neutral-400 md:text-[15px]"
                >
                  {gear.description}
                </motion.p>
              </motion.div>
            </AnimatePresence>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={browse}
                onMouseEnter={playHoverSound}
                className="hidden items-center gap-2 rounded-full border border-white/20 px-5 py-3.5 font-mono text-[11px] font-bold uppercase tracking-widest text-white/80 transition-colors hover:border-white hover:text-white md:inline-flex"
              >
                Browse the gear <ArrowDown size={15} />
              </button>
            </div>
          </div>

          {/* CENTRE: 3D gear */}
          <div className="order-1 md:order-2">
            <GearStage gear={gear} number={pad(index + 1)} dir={dir} onSwipe={step} />
          </div>

          {/* RIGHT: rate + kit picker */}
          <aside className="order-3 md:border-l md:border-white/10 md:pl-8" aria-label={`${gear.name} rental details`}>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-white/50">Rental rate</p>
            <p className="mt-1 font-display text-4xl tracking-wide md:text-5xl">On request</p>
            <p className="mt-1 text-sm text-neutral-400">Ask us for current dates and rates.</p>

            <div className="my-6 h-px bg-white/10" />

            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-white/50">Choose your kit</p>
            <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="Choose equipment">
              {/* Arrows sit with the picker on phones */}
              <span className="mr-1 flex gap-2 md:hidden">
                <ArrowButton label="Previous gear" onClick={() => step(-1)} small>
                  <ArrowLeft size={16} />
                </ArrowButton>
                <ArrowButton label="Next gear" onClick={() => step(1)} small>
                  <ArrowRight size={16} />
                </ArrowButton>
              </span>
              <NumberPicker items={items} active={index} onPick={(i) => go(i)} />
            </div>

            {/* Phones: "Rent to cart" lives here (desktop has it under the title) */}
            <RentButton
              gear={gear}
              className="mt-6 flex w-full items-center justify-between rounded-full bg-[#E50914] px-6 py-3.5 font-mono text-[11px] font-bold uppercase tracking-widest shadow-[0_0_30px_rgba(229,9,20,0.3)] transition-colors hover:bg-red-700 md:hidden"
            />
                        <button
              type="button"
              onClick={() => {
                playShutterSound();
                setEnquireGear(gear);
              }}
              onMouseEnter={playHoverSound}
              className="mt-6 flex w-full items-center justify-between rounded-full bg-white px-6 py-3.5 text-sm font-semibold text-black transition-colors hover:bg-[#E50914] hover:text-white"
            >
              <span className="flex items-center gap-2.5">
                <Phone size={16} /> Directly enquire
              </span>
              <ArrowUpRight size={16} />
            </button>
            {/* "Rent to cart" sits under "Directly enquire" (phones and desktop) */}
            <RentButton
              gear={gear}
              className="mt-3 flex w-full items-center justify-between rounded-full bg-[#E50914] px-6 py-3.5 font-mono text-[11px] font-bold uppercase tracking-widest shadow-[0_0_30px_rgba(229,9,20,0.3)] transition-colors hover:bg-red-700"
            />
            <Availability />
          </aside>
        </div>

        {/* Footer */}
        <footer className="relative z-10 flex flex-col gap-4 border-t border-white/[0.06] px-5 py-5 md:flex-row md:items-center md:justify-between md:px-9 md:py-6">
          <p className="hidden font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-white/40 md:block">
            Cinema equipment · Available to rent
          </p>
          <p className="hidden font-serif text-xl italic text-white/80 md:block">Confidence, framed in craft.</p>

          <button
            type="button"
            onClick={() => step(1)}
            onMouseEnter={playHoverSound}
            aria-label={`View next item: ${next.name}`}
            className="group flex items-center gap-4 self-stretch rounded-2xl border border-white/10 bg-white/[0.03] p-2 pr-4 text-left transition-colors hover:border-[#E50914]/60 md:self-auto"
          >
            <span className="relative h-12 w-16 overflow-hidden rounded-xl bg-[radial-gradient(circle,rgba(229,9,20,0.25),transparent_70%)]">
              <Image src={next.image} alt="" fill sizes="64px" className="object-contain p-1" />
            </span>
            <span className="flex-1">
              <span className="block font-mono text-[10px] uppercase tracking-[0.2em] text-white/50">Next in the rack</span>
              <span className="block font-display text-xl tracking-wide">{next.name}</span>
            </span>
            <ArrowRight size={18} className="transition-transform group-hover:translate-x-1" />
          </button>
        </footer>
      </motion.section>

      {/* ======================= 2. CHOOSE YOUR KIT ======================= */}
      <section ref={kitRef} className="scroll-mt-4 px-5 pb-16 pt-14 md:px-14 md:pb-24 md:pt-20">
        <div className="mb-8 flex flex-col gap-5 md:mb-10 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.22em] text-[#E50914] md:text-xs">
              04 / Cinema gear / {label}
            </p>
            <h2 className="mt-2 font-display text-[clamp(3rem,7vw,6rem)] uppercase leading-[0.9] tracking-wide">
              Choose your kit.
            </h2>
            <p className="mt-2 max-w-xl text-sm font-light text-neutral-400 md:text-base">
              All {total} {label.toLowerCase()} available to rent for your next production.
            </p>
          </div>
          <button
            type="button"
            onClick={() => ask(null)}
            onMouseEnter={playHoverSound}
            className="flex items-center gap-2 self-start font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-white/80 transition-colors hover:text-[#E50914] md:self-auto"
          >
            Need a complete package? <ArrowUpRight size={14} />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5">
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

      {/* ======================= 3. STUDIO BAND ======================= */}
      <section className="mx-5 mb-10 grid gap-6 border-t border-white/10 pt-10 md:mx-14 md:mb-14 md:grid-cols-[1.2fr_1fr_auto] md:items-center md:gap-10 md:pt-12">
        <div>
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.22em] text-white/50">
            Onset Production studio
          </p>
          <h2 className="mt-2 font-display text-[clamp(2.4rem,4.5vw,4rem)] uppercase leading-[0.95] tracking-wide">
            From the first setup to the <span className="text-[#E50914]">final frame.</span>
          </h2>
        </div>
        <p className="text-sm font-light leading-relaxed text-neutral-400 md:text-base">
          Production-ready camera, lens and lighting choices, backed by a team that knows the set.
        </p>
        <button
          type="button"
          onClick={() => jumpTo("contact")}
          onMouseEnter={playHoverSound}
          className="flex items-center justify-center gap-2 self-start rounded-full border border-white/25 px-6 py-3.5 text-sm font-semibold transition-colors hover:border-[#E50914] hover:bg-[#E50914] md:self-auto"
        >
          Talk to the studio <ArrowUpRight size={16} />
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
    </motion.div>
  );
}

/* ---------------------------------------------------------
 * Kit card in the "Choose your kit" grid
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
      className="group flex flex-col rounded-[22px] border border-white/10 bg-[#0C0C0C] p-2.5 text-left transition-colors hover:border-[#E50914]/50"
    >
      <span className="relative block aspect-[4/3] overflow-hidden rounded-2xl bg-[radial-gradient(ellipse_at_50%_55%,rgba(229,9,20,0.2),transparent_65%),linear-gradient(180deg,#141011,#0A0A0A)]">
        <Image
          src={gear.image}
          alt=""
          fill
          sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
          className="object-contain p-5 transition-transform duration-500 group-hover:scale-[1.06]"
        />
      </span>
      <span className="flex items-center justify-between px-2 pt-4 font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-white/50">
        {pad(i + 1)} / {gear.shortSpec}
        <ArrowUpRight size={14} className="text-[#E50914] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
      </span>
      <span className="px-2 pt-1 font-display text-3xl uppercase tracking-wide">{gear.name}</span>
      <span className="mx-2 mb-1 mt-3 flex items-center justify-between border-t border-white/10 pt-3 text-xs text-neutral-500">
        {gear.family}
        <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[#E50914]">Enquire</span>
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
      <button type="button" aria-label="Close details" onClick={onClose} className="absolute inset-0 bg-black/75" />

      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={`${gear.name} details`}
        className="relative max-h-[92svh] w-full max-w-5xl overflow-y-auto rounded-t-[24px] border border-white/10 bg-[linear-gradient(180deg,#140b0c,#0A0A0A)] p-3 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.9)] md:rounded-[24px] md:p-4"
        initial={{ y: 40, scale: 0.97, opacity: 0 }}
        animate={{ y: 0, scale: 1, opacity: 1 }}
        exit={{ y: 30, scale: 0.98, opacity: 0 }}
        transition={{ duration: 0.45, ease: EASE }}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-4 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-black/50 transition-colors hover:border-[#E50914] hover:bg-[#E50914]"
        >
          <X size={16} />
        </button>

        <div className="grid gap-5 md:grid-cols-[1.05fr_1fr] md:gap-8">
          {/* Art */}
          <div className="relative aspect-[4/3] overflow-hidden rounded-[18px] bg-[radial-gradient(ellipse_at_50%_55%,rgba(229,9,20,0.25),transparent_65%),linear-gradient(180deg,#161012,#0A0A0A)]">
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
            <span className="absolute bottom-3 right-4 font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-white/60">
              {gear.shortSpec}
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
                <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.22em] text-[#E50914]">
                  {pad(index + 1)} / Onset rentals
                </p>
                <h3 className="mt-2 font-display text-5xl uppercase leading-[0.9] tracking-wide md:text-6xl">{gear.name}</h3>
                <p className="mt-3 text-sm font-light leading-relaxed text-neutral-400">{gear.description}</p>
              </motion.div>
            </AnimatePresence>

            <div className="mt-6 flex items-center justify-between border-y border-white/10 py-4">
              <span className="text-sm text-neutral-400">Rental rate</span>
              <span className="font-display text-3xl tracking-wide">On request</span>
            </div>
            <p className="mt-3 text-xs text-neutral-500">Dates and rates confirmed by enquiry.</p>

            <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Switch equipment">
              <NumberPicker items={items} active={index} onPick={onIndexChange} />
            </div>

            <div className="mt-5 flex items-center gap-3">
              <button
                type="button"
                aria-label="Previous equipment"
                onClick={() => onIndexChange(index - 1)}
                onMouseEnter={playHoverSound}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#E50914] transition-colors hover:bg-red-700"
              >
                <ArrowLeft size={17} />
              </button>
              <button
                type="button"
                aria-label="Next equipment"
                onClick={() => onIndexChange(index + 1)}
                onMouseEnter={playHoverSound}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#E50914] transition-colors hover:bg-red-700"
              >
                <ArrowRight size={17} />
              </button>
              <RentButton
                gear={gear}
                className="flex flex-1 items-center justify-between rounded-full bg-white px-5 py-3 text-sm font-semibold text-black transition-colors hover:bg-[#E50914] hover:text-white"
              />
            </div>

            <button
              type="button"
              onClick={() => onEnquire(gear)}
              onMouseEnter={playHoverSound}
              className="mt-3 flex items-center justify-center gap-2 self-start py-1 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-white/70 transition-colors hover:text-[#E50914]"
            >
              <Phone size={14} /> Directly enquire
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
  number,
  dir,
  onSwipe,
}: {
  gear: RentalEquipment;
  number: string;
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
      <span className="absolute left-0 top-0 z-10 font-mono text-[11px] font-semibold uppercase tracking-[0.22em] text-white/50">
        Onset / {number}
      </span>
      {/* Giant outline number behind the gear */}
      <AnimatePresence initial={false}>
        <motion.span
          key={gear.id}
          aria-hidden
          className="pointer-events-none absolute inset-0 flex items-center justify-center font-display text-[clamp(10rem,26vw,24rem)] leading-none text-transparent"
          style={{ WebkitTextStroke: "1px rgba(255,255,255,0.07)" }}
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 1.08 }}
          transition={{ duration: 0.7, ease: EASE }}
        >
          {number}
        </motion.span>
      </AnimatePresence>

      {/* Soft red rim light + floor shadow */}
      <div className="pointer-events-none absolute inset-[12%] rounded-full bg-[radial-gradient(circle,rgba(229,9,20,0.22),transparent_65%)]" />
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

      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={gear.id}
          className="absolute bottom-0 right-0 z-10 font-mono text-[11px] font-semibold uppercase tracking-[0.22em] text-white/60"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.35 }}
        >
          {gear.shortSpec}
        </motion.span>
      </AnimatePresence>
    </motion.div>
  );
}

/* ---------- 01 · 02 · 03 · 04 picker (only this category) ---------- */
function NumberPicker({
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
    <>
      {items.map((g, i) => (
        <button
          key={g.id}
          type="button"
          onClick={() => i !== active && onPick(i)}
          onMouseEnter={playHoverSound}
          aria-label={`Select ${g.name}`}
          aria-pressed={i === active}
          className={`h-11 w-11 rounded-full border font-mono text-xs font-semibold transition-all duration-300 ${
            i === active
              ? "border-white bg-white text-black shadow-[0_0_24px_rgba(255,255,255,0.25)]"
              : "border-white/20 text-white/70 hover:border-[#E50914] hover:text-white"
          }`}
        >
          {pad(i + 1)}
        </button>
      ))}
    </>
  );
}

function Availability() {
  return (
    <p className="mt-3 flex items-center gap-2 text-xs text-neutral-500">
      <span className="relative flex h-2 w-2">
        <span className="absolute inset-0 animate-ping rounded-full bg-[#E50914]/60" />
        <span className="relative h-2 w-2 rounded-full bg-[#E50914]" />
      </span>
      Availability confirmed by enquiry
    </p>
  );
}

/* ---------- Small round arrow button ---------- */
function ArrowButton({
  label,
  onClick,
  small,
  children,
}: {
  label: string;
  onClick: () => void;
  small?: boolean;
  children: React.ReactNode;
}) {
  const { playHoverSound } = useSound();
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      onMouseEnter={playHoverSound}
      className={`flex items-center justify-center rounded-full border border-white/20 text-white transition-colors hover:border-[#E50914] hover:bg-[#E50914] ${
        small ? "h-11 w-11" : "h-12 w-12"
      }`}
    >
      {children}
    </button>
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