"use client";

/* =============================================================
 * MOBILE GEAR STACK  (phones only – desktop keeps the wheel)
 *
 * The section pins to the screen and the category cards lie
 * stacked on top of each other. Each bit of scroll swipes the top
 * card off to the side (left, right, left…), revealing the next one
 * underneath. After the
 * last card the page scrolls on normally; scrolling back up brings
 * the cards back onto the stack.
 *
 * Tap a card to open that category's gear.
 * Card size follows the phone's screen (width and height).
 * ============================================================= */

import Image from "next/image";
import { motion, useMotionValueEvent, useScroll, useSpring, useTransform, type MotionValue } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useSound } from "@/components/fx/SoundProvider";
import { rentalEquipment } from "@/lib/rental-equipment";

interface StackCard {
  name: string;
  category: string;
  img?: string;
  tagline: string;
}

// Order on phones: most important first
const CARDS: StackCard[] = [
  { name: "Cameras", category: "cameras", img: "/images/gear/sony-fx3.png", tagline: "Cinema & mirrorless bodies" },
  { name: "Lenses", category: "lenses", img: "/images/gear/lens-prime.png", tagline: "Primes, zooms & anamorphic" },
  { name: "Lights", category: "lighting", img: "/images/gear/amaran-200d.png", tagline: "COB lights & softboxes" },
  { name: "Tripods", category: "tripods", img: "/images/gear/tripod.png", tagline: "Fluid heads & support" },
  { name: "More gear", category: "more", tagline: "Need something else? Ask us" },
];

/** Scroll needed per card, in screen heights. Bigger = slower flips. */
const SCROLL_PER_CARD = 0.75;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

interface MobileGearStackProps {
  onOpen: (categoryId: string, name: string) => void;
}

export default function MobileGearStack({ onOpen }: MobileGearStackProps) {
  const ref = useRef<HTMLDivElement>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  const total = CARDS.length;

  // 0 → 1 while the section is pinned
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const smooth = useSpring(scrollYProgress, { stiffness: 140, damping: 26, restDelta: 0.0005 });
  // Position in the deck: 0 = first card on top, total-1 = last card
  const deck = useTransform(smooth, (p) => p * (total - 1));

  const [active, setActive] = useState(0);
  useMotionValueEvent(deck, "change", (v) => setActive(clamp(Math.round(v), 0, total - 1)));

  // Card size from the space left on screen under the title
  const [card, setCard] = useState({ w: 300, h: 400 });
  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const update = () => {
      const peek = 34; // room for the cards peeking out behind
      const w = Math.min(el.clientWidth - 40, 420);
      const h = Math.min(el.clientHeight - peek - 8, w * 1.42);
      setCard({ w: Math.round(Math.max(220, Math.min(w, h / 1.15))), h: Math.round(Math.max(300, h)) });
    };
    const ro = new ResizeObserver(update);
    ro.observe(el);
    update();
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={ref} className="relative" style={{ height: `${100 + (total - 1) * SCROLL_PER_CARD * 100}svh` }}>
      <div className="sticky top-0 flex h-svh flex-col overflow-hidden pt-14">
        {/* Title */}
        <div className="relative z-20 px-4 text-center">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-[#E50914]">
            04 / Cinema gear / Rental
          </p>
          <h2 className="font-display text-[clamp(3rem,15vw,4.5rem)] uppercase leading-[0.9] tracking-wide text-white">
            Equipment
          </h2>
          <p className="mx-auto mt-1 max-w-xs text-[13px] font-light leading-relaxed text-neutral-400">
            Professional cinema equipment for productions that demand more.
          </p>
        </div>

        {/* The deck */}
        <div ref={areaRef} className="relative mt-4 flex-1">
          {/* Red glow behind the deck */}
          <div className="pointer-events-none absolute inset-x-0 top-1/3 mx-auto h-2/3 w-[90%] rounded-full bg-[radial-gradient(ellipse,rgba(229,9,20,0.22),transparent_65%)]" />
          {CARDS.map((c, i) => (
            <DeckCard
              key={c.category}
              card={c}
              i={i}
              total={total}
              deck={deck}
              w={card.w}
              h={card.h}
              onOpen={onOpen}
            />
          ))}
        </div>

        {/* Progress + hint */}
        <div className="relative z-20 flex flex-col items-center gap-2.5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3">
          <div className="flex items-center gap-1.5" aria-hidden>
            {CARDS.map((c, i) => (
              <span
                key={c.category}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  i === active ? "w-6 bg-[#E50914]" : "w-1.5 bg-white/25"
                }`}
              />
            ))}
          </div>
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-white/50">
            {active < total - 1 ? "Scroll to flip · tap to open" : "Tap to open · keep scrolling"}
          </p>
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------
 * One card in the deck.
 *  d < 0  → still waiting underneath (peeks out, smaller)
 *  0..1   → on top, swiping off to the side as you scroll
 *  ≥ 1    → gone
 * --------------------------------------------------------- */
function DeckCard({
  card,
  i,
  total,
  deck,
  w,
  h,
  onOpen,
}: {
  card: StackCard;
  i: number;
  total: number;
  deck: MotionValue<number>;
  w: number;
  h: number;
  onOpen: (categoryId: string, name: string) => void;
}) {
  const { playShutterSound } = useSound();
  const [missing, setMissing] = useState(!card.img);
  const count = rentalEquipment.filter((g) => g.category === card.category).length;
  const isLast = i === total - 1;

  // How far this card has gone (negative = still under the stack)
  const d = useTransform(deck, (v) => (isLast ? Math.min(v - i, 0) : v - i));

  // Swipe direction alternates: card 1 left, card 2 right, …
  const side = i % 2 ? 1 : -1;
  const x = useTransform(d, (v) => (v < 0 ? 0 : side * v * (w + 90)));
  const y = useTransform(d, (v) => (v < 0 ? Math.max(v, -3) * 16 : v * 40));
  const scale = useTransform(d, (v) => (v < 0 ? 1 + Math.max(v, -3) * 0.06 : 1 - v * 0.06));
  const rotate = useTransform(d, (v) => (v < 0 ? 0 : side * v * 16));
  const opacity = useTransform(d, (v) => (v < -3 ? 0 : v < 0 ? 1 : 1 - clamp((v - 0.35) / 0.55, 0, 1)));
  const shade = useTransform(d, (v) => (v < 0 ? Math.min(-v, 3) * 0.22 : 0)); // darkens cards underneath

  return (
    <motion.div
      className="absolute left-1/2 top-[34px]"
      style={{
        width: w,
        height: h,
        marginLeft: -w / 2,
        x,
        y,
        scale,
        rotate,
        opacity,
        zIndex: total - i,
        transformOrigin: "50% 100%",
        willChange: "transform",
      }}
    >
      <button
        type="button"
        onClick={() => {
          playShutterSound();
          onOpen(card.category, card.name);
        }}
        aria-label={`${card.name} – view gear`}
        className="group relative block h-full w-full overflow-hidden rounded-[28px] border border-white/10 bg-[#0A0A0A] text-left shadow-[0_24px_50px_-18px_rgba(0,0,0,0.95)] active:scale-[0.98] transition-transform"
      >
        {/* Studio tile + red glow */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_38%,rgba(229,9,20,0.32),transparent_62%),linear-gradient(180deg,#171012,#090909)]" />

        {/* Gear image or "more soon" mark */}
        {missing ? (
          <div className="absolute inset-x-0 top-0 flex h-[62%] flex-col items-center justify-center gap-3">
            <span className="flex h-20 w-20 items-center justify-center rounded-full border border-dashed border-white/25 font-display text-4xl text-white/60">
              +
            </span>
            <span className="font-mono text-[10px] uppercase tracking-[0.25em] text-white/40">More gear soon</span>
          </div>
        ) : (
          <div className="absolute inset-x-[6%] top-[5%] h-[58%]">
            {/* PERF: painted floor shadow instead of a live drop-shadow filter (that filter
                was re-drawn every frame while the card swipes). Looks the same. */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-[18%] bottom-[2%] h-[14%] rounded-[50%] bg-[radial-gradient(closest-side,rgba(0,0,0,0.65),transparent)]"
            />
            <Image
              src={card.img!}
              alt={card.name}
              fill
              sizes={`${w}px`}
              onError={() => setMissing(true)}
              className="object-contain"
            />
          </div>
        )}

        {/* Text */}
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/80 to-transparent p-5 pt-10">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-[#E50914]">
            {String(i + 1).padStart(2, "0")} / {String(total).padStart(2, "0")}
            <span className="text-white/40"> · {count > 0 ? `${count} available` : "On request"}</span>
          </p>
          <h3 className="mt-1 font-display text-[clamp(2.6rem,13vw,3.6rem)] uppercase leading-[0.9] tracking-wide text-white">
            {card.name}
          </h3>
          <div className="mt-2 flex items-center justify-between gap-3">
            <p className="text-[13px] font-light text-neutral-400">{card.tagline}</p>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#E50914] text-white shadow-[0_0_24px_rgba(229,9,20,0.45)]">
              <ArrowUpRight size={18} />
            </span>
          </div>
        </div>

        {/* Darkens the cards waiting underneath */}
        <motion.div className="pointer-events-none absolute inset-0 bg-black" style={{ opacity: shade }} />
      </button>
    </motion.div>
  );
}