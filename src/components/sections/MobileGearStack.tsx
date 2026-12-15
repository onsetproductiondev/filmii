"use client";

/* =============================================================
 * MOBILE GEAR STACK  (phones only – desktop keeps the wheel)
 *
 * The section pins to the screen and the category cards lie
 * stacked on top of each other. Each bit of scroll swipes the top
 * card off to the side (left, right, left…), revealing the next one
 * underneath. After the last card the page scrolls on normally;
 * scrolling back up brings the cards back onto the stack.
 *
 * Tap a card to open that category's gear.
 * Card size follows the phone's screen (width and height).
 * Each card is a full-bleed photo: swap the `img` URLs below for your own.
 *
 * PERFORMANCE (why this version doesn't lag):
 * - One small animation loop writes each card's transform straight to the
 *   DOM. No framer-motion values, no React re-render per frame.
 * - The cards follow the finger with a short, quick ease instead of a
 *   spring, so they never trail behind or wobble after you stop.
 * - The section's position is measured once (and on resize), never
 *   while scrolling.
 * - Only the cards you can see are drawn: cards deep in the stack or
 *   already swiped away are hidden and drop their GPU layer.
 * - Lighter shadows, so each card's layer stays small on phone GPUs.
 * ============================================================= */

import Image from "next/image";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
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
/** How fast the cards catch up with the finger (0-1). Higher = snappier, lower = smoother. */
const EASE = 0.32;
/** Cards waiting underneath that are still drawn (the rest are hidden). */
const VISIBLE_BELOW = 3;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

interface MobileGearStackProps {
  onOpen: (categoryId: string, name: string) => void;
}

export default function MobileGearStack({ onOpen }: MobileGearStackProps) {
  const ref = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const shadeRefs = useRef<(HTMLDivElement | null)[]>([]);
  const total = CARDS.length;

  const [active, setActive] = useState(0);
  const activeRef = useRef(0);

  // Card size from the space left on screen under the title
  const [card, setCard] = useState({ w: 300, h: 400 });
  const cardRef = useRef(card);

  // animation state lives in refs: frames never go through React
  const m = useRef({ pos: 0, target: 0, raf: 0, top: 0, range: 1 });
  // last values written per card, so the DOM is only touched when something changed
  const lastVis = useRef<boolean[]>([]);
  const lastShade = useRef<number[]>([]);

  /* -- draw one frame: place every card from the current deck position -- */
  const draw = useCallback(() => {
    const pos = m.current.pos;
    const { w } = cardRef.current;

    for (let i = 0; i < total; i++) {
      const el = cardRefs.current[i];

      if (!el) continue;

      const isLast = i === total - 1;
      // how far this card has gone (negative = still under the stack)
      const d = isLast ? Math.min(pos - i, 0) : pos - i;
      const visible = d > -VISIBLE_BELOW - 0.5 && d < 1;

      if (lastVis.current[i] !== visible) {
        lastVis.current[i] = visible;
        el.style.visibility = visible ? "visible" : "hidden";
        el.style.willChange = visible ? "transform, opacity" : "auto";
      }

      if (!visible) continue;

      // swipe direction alternates: card 1 left, card 2 right, …
      const side = i % 2 ? 1 : -1;
      const under = Math.max(d, -VISIBLE_BELOW);
      const x = d < 0 ? 0 : side * d * (w + 90);
      const y = d < 0 ? under * 16 : d * 40;
      const scale = d < 0 ? 1 + under * 0.06 : 1 - d * 0.06;
      const rotate = d < 0 ? 0 : side * d * 16;
      const opacity = d < 0 ? 1 : 1 - clamp((d - 0.35) / 0.55, 0, 1);

      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${rotate.toFixed(
        2,
      )}deg) scale(${scale.toFixed(4)})`;
      el.style.opacity = opacity.toFixed(3);

      // darkens the cards waiting underneath (rounded, so it rarely changes)
      const shade = d < 0 ? Math.round(Math.min(-d, VISIBLE_BELOW) * 0.22 * 100) / 100 : 0;
      const sh = shadeRefs.current[i];

      if (sh && lastShade.current[i] !== shade) {
        lastShade.current[i] = shade;
        sh.style.opacity = String(shade);
      }
    }

    const idx = clamp(Math.round(pos), 0, total - 1);

    if (idx !== activeRef.current) {
      activeRef.current = idx;
      setActive(idx); // re-renders only the dots, only when the top card changes
    }
  }, [total]);

  /* -- ease towards the scroll position; stops by itself when it arrives -- */
  const tick = useRef<() => void>(() => {});

  useEffect(() => {
    tick.current = () => {
      const s = m.current;
      const next = s.pos + (s.target - s.pos) * EASE;

      s.pos = Math.abs(s.target - next) < 0.001 ? s.target : next;
      draw();
      s.raf = s.pos === s.target ? 0 : requestAnimationFrame(() => tick.current());
    };
  }, [draw]);

  /* -- measure the section once (and on resize), never while scrolling -- */
  const measure = useCallback(() => {
    const el = ref.current;
    const stage = stageRef.current;

    if (!el || !stage) return;

    m.current.top = el.getBoundingClientRect().top + window.scrollY;
    m.current.range = Math.max(1, el.offsetHeight - stage.offsetHeight);
  }, []);

  const readScroll = useCallback(() => {
    const s = m.current;
    const p = clamp((window.scrollY - s.top) / s.range, 0, 1);

    s.target = p * (total - 1);

    if (!s.raf) s.raf = requestAnimationFrame(() => tick.current());
  }, [total]);

  // start exactly where the page already is (reload / Back button), no animation
  useIsoLayoutEffect(() => {
    measure();
    const s = m.current;

    s.target = s.pos = clamp((window.scrollY - s.top) / s.range, 0, 1) * (total - 1);
    draw();
  }, [measure, draw, total]);

  useEffect(() => {
    const s = m.current;

    window.addEventListener("scroll", readScroll, { passive: true });

    // sections above can change height after load (images, fonts…): re-measure then
    const pageObserver = new ResizeObserver(() => {
      measure();
      readScroll();
    });

    pageObserver.observe(document.body);

    return () => {
      window.removeEventListener("scroll", readScroll);
      pageObserver.disconnect();
      cancelAnimationFrame(s.raf);
      s.raf = 0;
    };
  }, [readScroll, measure]);

  // card size follows the space under the title
  useEffect(() => {
    const el = areaRef.current;

    if (!el) return;

    const update = () => {
      const peek = 34; // room for the cards peeking out behind
      // big cards: almost the full width and the whole space under the title
      const w = Math.min(el.clientWidth - 24, 460);
      const h = Math.min(el.clientHeight - peek - 4, w * 1.6);
      const next = { w: Math.round(Math.max(240, w)), h: Math.round(Math.max(320, h)) };

      setCard((prev) => (prev.w === next.w && prev.h === next.h ? prev : next));
    };
    const ro = new ResizeObserver(update);

    ro.observe(el);
    update();

    return () => ro.disconnect();
  }, []);

  // after a size change, redraw with the new card width
  useEffect(() => {
    cardRef.current = card;
    draw();
  }, [card, draw]);

  return (
    <div ref={ref} className="relative" style={{ height: `${100 + (total - 1) * SCROLL_PER_CARD * 100}svh` }}>
      <div ref={stageRef} className="sticky top-0 flex h-svh flex-col overflow-hidden pt-14">
        {/* Title */}
        <div className="relative z-20 px-4 text-center">
          <h2 className="font-display text-[clamp(2.55rem,12.75vw,3.82rem)] leading-[0.9] text-white">
            The gear <span className="serif-em">room</span>
          </h2>
          <p className="mx-auto mt-1 max-w-xs text-[13px] font-light leading-relaxed text-neutral-400">
            Professional cinema equipment for productions that demand more.
          </p>
        </div>

        {/* The deck */}
        <div ref={areaRef} className="relative mt-4 flex-1">
          {/* Red glow behind the deck */}
          <div className="pointer-events-none absolute inset-x-0 top-1/3 mx-auto h-2/3 w-[90%] rounded-full bg-[radial-gradient(ellipse,rgba(225,0,15,0.099),transparent_65%)]" />
          {CARDS.map((c, i) => (
            <DeckCard
              key={c.category}
              card={c}
              i={i}
              total={total}
              w={card.w}
              h={card.h}
              onOpen={onOpen}
              cardRef={(el) => {
                cardRefs.current[i] = el;
              }}
              shadeRef={(el) => {
                shadeRefs.current[i] = el;
              }}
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
                  i === active ? "w-6 bg-[#E1000F]" : "w-1.5 bg-white/25"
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
 * One card in the deck. Its position is written by the parent's
 * animation loop (transform + opacity), so this only renders when
 * the card size changes.
 * --------------------------------------------------------- */
function DeckCard({
  card,
  i,
  total,
  w,
  h,
  onOpen,
  cardRef,
  shadeRef,
}: {
  card: StackCard;
  i: number;
  total: number;
  w: number;
  h: number;
  onOpen: (categoryId: string, name: string) => void;
  cardRef: (el: HTMLDivElement | null) => void;
  shadeRef: (el: HTMLDivElement | null) => void;
}) {
  const { playShutterSound } = useSound();
  const [missing, setMissing] = useState(!card.img);
  const count = rentalEquipment.filter((g) => g.category === card.category).length;

  return (
    <div
      ref={cardRef}
      className="absolute left-1/2 top-[34px]"
      style={{
        width: w,
        height: h,
        marginLeft: -w / 2,
        zIndex: total - i,
        transformOrigin: "50% 100%",
        // first paint before the loop runs: cards stacked, deeper ones hidden
        visibility: i <= VISIBLE_BELOW ? "visible" : "hidden",
        transform: `translate3d(0, ${-Math.min(i, VISIBLE_BELOW) * 16}px, 0) scale(${1 - Math.min(i, VISIBLE_BELOW) * 0.06})`,
        contain: "layout paint",
      }}
    >
      <button
        type="button"
        onClick={() => {
          playShutterSound();
          onOpen(card.category, card.name);
        }}
        aria-label={`${card.name} – view gear`}
        className="group relative block h-full w-full overflow-hidden rounded-[28px] border border-white/10 bg-[#131115] text-left shadow-[0_14px_28px_-14px_rgba(0,0,0,0.9)] active:scale-[0.98] transition-transform"
      >
        {/* Full-bleed photo (dark tile with a red glow if it can't load) */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_38%,rgba(225,0,15,0.22),transparent_62%),linear-gradient(180deg,#171012,#090909)]" />
        {!missing && (
          <Image
            src={card.img!}
            alt={card.name}
            fill
            sizes={`${w}px`}
            priority={i < 2}
            draggable={false}
            onError={() => setMissing(true)}
            className="object-cover"
          />
        )}

        {/* Text */}
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/75 to-transparent p-5 pt-24">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-[#E1000F]">
            {String(i + 1).padStart(2, "0")} / {String(total).padStart(2, "0")}
            <span className="text-white/40"> · {count > 0 ? `${count} available` : "On request"}</span>
          </p>
          <h3 className="mt-1 font-display text-[clamp(2.21rem,11.05vw,3.06rem)] leading-[0.9] text-white">
            {card.name}
          </h3>
          <p className="mt-2 text-[13px] font-light text-neutral-300">{card.tagline}</p>
        </div>

        {/* Darkens the cards waiting underneath */}
        <div
          ref={shadeRef}
          className="pointer-events-none absolute inset-0 bg-black"
          style={{ opacity: Math.min(i, VISIBLE_BELOW) * 0.22 }}
        />
      </button>
    </div>
  );
}