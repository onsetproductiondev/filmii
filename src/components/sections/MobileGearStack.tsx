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
 * Each card is a full-bleed photo: swap the `img` URLs below for your own.
 * ============================================================= */

import Image from "next/image";
import { motion, useMotionValueEvent, useScroll, useSpring, useTransform, type MotionValue } from "framer-motion";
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
  {
    name: "Cameras",
    category: "cameras",
    img: "https://images.unsplash.com/photo-1612548403247-aa2873e9422d?q=80&w=1000&auto=format&fit=crop",
    tagline: "Cinema & mirrorless bodies",
  },
  {
    name: "Lenses",
    category: "lenses",
    img: "https://images.unsplash.com/photo-1582994254571-52c62d96ebab?q=80&w=1000&auto=format&fit=crop",
    tagline: "Primes, zooms & anamorphic",
  },
  {
    name: "Lights",
    category: "lighting",
    img: "https://images.unsplash.com/photo-1471341971476-ae15ff5dd4ea?q=80&w=1000&auto=format&fit=crop",
    tagline: "COB lights & softboxes",
  },
  {
    name: "Tripods",
    category: "tripods",
    img: "https://images.unsplash.com/photo-1545254000-6c843440c5cd?q=80&w=1000&auto=format&fit=crop",
    tagline: "Fluid heads & support",
  },
  {
    name: "More gear",
    category: "more",
    img: "https://images.unsplash.com/photo-1612544409025-e1f6a56c1152?q=80&w=1000&auto=format&fit=crop",
    tagline: "Need something else? Ask us",
  },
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
      // Big cards: almost the full width and the whole space under the title
      const w = Math.min(el.clientWidth - 24, 460);
      const h = Math.min(el.clientHeight - peek - 4, w * 1.6);
      setCard({ w: Math.round(Math.max(240, w)), h: Math.round(Math.max(320, h)) });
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
          <div className="pointer-events-none absolute inset-x-0 top-1/3 mx-auto h-2/3 w-[90%] rounded-full bg-[radial-gradient(ellipse,rgba(229,9,20,0.099),transparent_65%)]" />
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

        {/* Progress dots */}
        <div className="relative z-20 flex flex-col items-center pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3">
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
        className="group relative block h-full w-full overflow-hidden rounded-[28px] border border-white/10 bg-[#131115] text-left shadow-[0_24px_50px_-18px_rgba(0,0,0,0.95)] active:scale-[0.98] transition-transform"
      >
        {/* Full-bleed photo (dark tile with a red glow if it can't load) */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_38%,rgba(229,9,20,0.22),transparent_62%),linear-gradient(180deg,#171012,#090909)]" />
        {!missing && (
          <Image
            src={card.img!}
            alt={card.name}
            fill
            sizes={`${w}px`}
            priority={i === 0}
            onError={() => setMissing(true)}
            className="object-cover"
          />
        )}

        {/* Text */}
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/75 to-transparent p-5 pt-24">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-[#E50914]">
            {String(i + 1).padStart(2, "0")} / {String(total).padStart(2, "0")}
            <span className="text-white/40"> · {count > 0 ? `${count} available` : "On request"}</span>
          </p>
          <h3 className="mt-1 font-display text-[clamp(2.6rem,13vw,3.6rem)] uppercase leading-[0.9] tracking-wide text-white">
            {card.name}
          </h3>
          <p className="mt-2 text-[13px] font-light text-neutral-300">{card.tagline}</p>
        </div>

        {/* Darkens the cards waiting underneath */}
        <motion.div className="pointer-events-none absolute inset-0 bg-black" style={{ opacity: shade }} />
      </button>
    </motion.div>
  );
}