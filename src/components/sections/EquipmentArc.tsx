"use client";

/* =============================================================
 * EQUIPMENT ARC  (wheel style)
 *
 * Gear cards stand on the rim of a hub circle at the bottom
 * centre, like spokes of a wheel. As the section scrolls into
 * view the cards rise and fan out around the hub. The wheel is
 * sized so the outer cards always run off the screen edges.
 *
 * Desktop: hover lifts a card, partly straightens it and zooms
 *          the photo a little. Click opens its category (onOpen).
 * Mobile:  swipe left / right to spin the wheel, tap to open.
 *
 * Knobs to tune are in ARC below.
 * ============================================================= */

import Image from "next/image";
import {
  animate,
  motion,
  useMotionValue,
  useScroll,
  useInView,
  useSpring,
  useTransform,
  type MotionValue,
  type PanInfo,
} from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { useSound } from "@/components/fx/SoundProvider";

export interface ArcItem {
  /** Shown on the card (category name only) */
  name: string;
  /** Category opened on click: "cameras" | "lenses" | "lighting" | "tripods" | "more" */
  category: string;
  /** Full-bleed photo for the card. Missing / failed → "more gear soon" card */
  img?: string;
}

// Cards on the wheel, left → right. The middle one sits at the top.
// Same photos as the phone cards (MobileGearStack.tsx): swap the URLs for your own.
export const ARC_ITEMS: ArcItem[] = [
  {
    name: "More gear",
    category: "more",
    img: "https://images.unsplash.com/photo-1612544409025-e1f6a56c1152?q=75&w=720&auto=format&fit=crop",
  },
  {
    name: "Lenses",
    category: "lenses",
    img: "https://images.unsplash.com/photo-1582994254571-52c62d96ebab?q=75&w=720&auto=format&fit=crop",
  },
  {
    name: "Cameras",
    category: "cameras",
    img: "https://images.unsplash.com/photo-1612548403247-aa2873e9422d?q=75&w=720&auto=format&fit=crop",
  },
  {
    name: "Lights",
    category: "lighting",
    img: "https://images.unsplash.com/photo-1471341971476-ae15ff5dd4ea?q=75&w=720&auto=format&fit=crop",
  },
  {
    name: "Tripods",
    category: "tripods",
    img: "https://images.unsplash.com/photo-1545254000-6c843440c5cd?q=75&w=720&auto=format&fit=crop",
  },
];

/* ---------- Knobs ---------- */
const ARC = {
  /** Card height as a fraction of screen width (desktop), capped by screen height. */
  cardHDesktop: 0.27,
  /** Card height as a fraction of screen width (mobile). */
  cardHMobile: 0.46,
  /** Hub radius as a fraction of card height. Smaller = tighter wheel. */
  hubRatioDesktop: 0.8,
  hubRatioMobile: 0.62,
  /** Most of the hub that may show above the bottom edge, as a fraction of card height. */
  hubCapDesktop: 0.6,
  hubCapMobile: 1.2,
  /** Tilt of the outermost card in degrees. Bigger = more curve / wider reach. */
  outerAngle: 30,
  /** Most that neighbouring cards may overlap (0 = touching, 0.5 = half covered). */
  overlap: 0.38,
  /** How much a hovered card straightens (0 = not at all, 1 = fully upright). */
  straighten: 0.45,
  startSpread: 3, // fan angle while the cards are still rising
  hoverY: -36, // how far a hovered card lifts (desktop)
  /** Idle float: how far cards bob (px) and how long one bob takes (s). */
  floatY: 8,
  floatDuration: 4.5,
  /** Seconds for the hub's text ring to turn once. Bigger = slower. */
  ringSeconds: 120,
  hubLabel: "GEAR",
  hubRing: "ONSET • CINEMA GEAR • RENTAL • ",
};

interface Cfg {
  mobile: boolean;
  cardW: number;
  cardH: number;
  hubR: number; // radius of the centre circle the cards stand on
  hubDrop: number; // how far the wheel centre sits below the stage bottom
  pivot: number; // distance from a card's top edge to the wheel centre
  spread: number; // degrees between neighbouring cards
  stageH: number;
  lift: number;
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const SINK = 10; // card bottoms tuck this many px behind the hub

function getCfg(W: number, H: number, total: number): Cfg {
  const mobile = W < 768;

  const cardH = Math.round(
    mobile
      ? clamp(W * ARC.cardHMobile, 150, 210)
      : clamp(Math.min(W * ARC.cardHDesktop, H * 0.55), 260, 480),
  );
  const cardW = Math.round(cardH * 0.72);

  const half = (total - 1) / 2;
  const outer = (ARC.outerAngle * Math.PI) / 180;

  // Wheel big enough that the outermost card (tilted ARC.outerAngle)
  // reaches past the screen edge with its outer top corner
  const pivotNeeded = (W * 0.53 - (cardW / 2) * Math.cos(outer)) / Math.sin(outer);
  const ratio = mobile ? ARC.hubRatioMobile : ARC.hubRatioDesktop;
  const hubR = Math.round(Math.max(cardH * ratio, pivotNeeded - cardH + SINK));

  // Angle between cards: enough to reach the edge, and at least enough
  // that neighbours overlap by no more than ARC.overlap of a card width
  const overlapSpread = ((cardW * (1 - ARC.overlap)) / (hubR + cardH * 0.55)) * (180 / Math.PI);
  const spread = Math.max(overlapSpread, ARC.outerAngle / half);

  // Show only the top cap of the hub; the rest hides below the edge so
  // the wheel fits the screen
  const cap = Math.min(hubR, cardH * (mobile ? ARC.hubCapMobile : ARC.hubCapDesktop));
  const hubDrop = Math.round(hubR - cap);

  return {
    mobile,
    cardW,
    cardH,
    hubR,
    hubDrop,
    pivot: cardH + hubR - SINK,
    spread,
    // hover room + card + visible cap of the hub
    stageH: Math.round(cardH + hubR - hubDrop + (mobile ? 24 : 56)),
    lift: mobile ? 160 : 240,
  };
}

/** Width of an element + window height, kept up to date on resize. */
function useSize(ref: React.RefObject<HTMLElement | null>) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setSize({ w: el.clientWidth, h: window.innerHeight });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    window.addEventListener("resize", update);
    update();
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [ref]);
  return size;
}

interface EquipmentArcProps {
  onOpen: (categoryId: string, name: string) => void;
}

export default function EquipmentArc({ onOpen }: EquipmentArcProps) {
  const ref = useRef<HTMLDivElement>(null);
  const bleedRef = useRef<HTMLDivElement>(null);
  const size = useSize(bleedRef);
  const total = ARC_ITEMS.length;
  const cfg = getCfg(size.w || 1280, size.h || 800, total);
  const [hovered, setHovered] = useState<number | null>(null);
  // Pause the idle animations (float + ring) while the wheel is off screen
  const inView = useInView(bleedRef, { margin: "200px 0px" });

  // Finishes once the whole wheel is on screen
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end end"] });
  // Settles quickly once scrolling stops, so the wheel isn't still redrawing for seconds afterwards
  const progress = useSpring(scrollYProgress, { stiffness: 140, damping: 30, restDelta: 0.004, restSpeed: 0.01 });
  const titleY = useTransform(progress, [0, 1], [80, 0]);
  // Hub rises into place (a move, not a resize: resizing the big grain circle
  // forced the browser to repaint it on every frame and caused the scroll lag)
  const hubY = useTransform(progress, [0.15, 1], [cfg.hubR * 0.35, 0]);
  const hubOpacity = useTransform(progress, [0.1, 0.6], [0, 1]);

  /* ---------- Mobile: swipe to spin the wheel ---------- */
  const spin = useMotionValue(0); // extra rotation in degrees
  const panStart = useRef(0);
  const dragged = useRef(false);
  const maxSpin = ((total - 1) / 2) * cfg.spread;

  useEffect(() => {
    if (!cfg.mobile) spin.set(0);
  }, [cfg.mobile, spin]);

  // Finger drags along the middle of the cards
  const toDeg = (px: number) => ((px / (cfg.hubR + cfg.cardH * 0.55)) * 180) / Math.PI;

  const onPanStart = () => {
    spin.stop();
    panStart.current = spin.get();
    dragged.current = true;
  };
  const onPan = (_: PointerEvent, info: PanInfo) => {
    spin.set(clamp(panStart.current + toDeg(info.offset.x), -maxSpin - 6, maxSpin + 6));
  };
  const onPanEnd = (_: PointerEvent, info: PanInfo) => {
    // Throw, then snap to the nearest card
    const thrown = spin.get() + toDeg(info.velocity.x * 0.25);
    const snapped = clamp(Math.round(thrown / cfg.spread) * cfg.spread, -maxSpin, maxSpin);
    void animate(spin, snapped, { type: "spring", stiffness: 220, damping: 28 });
    window.setTimeout(() => (dragged.current = false), 50);
  };

  return (
    <div ref={ref} className="relative">
      {/* Title */}
      <motion.div style={{ y: titleY, opacity: progress }} className="relative z-20 text-center">
        <h2 className="font-display text-[clamp(2.6rem,9vw,6.2rem)] leading-[0.95] text-white">
          The gear <span className="serif-em">room</span>
        </h2>
        <p className="mx-auto mt-2 max-w-md px-4 text-[13px] font-light leading-relaxed text-neutral-400 sm:text-base">
          Professional cinema equipment for productions that demand more.
        </p>
      </motion.div>

      {/* Wheel stage: full screen width (breaks out of the page padding).
          The wheel's centre sits on the bottom edge, so only the top half
          of the hub shows and the outer cards sink off the sides. */}
      <motion.div
        ref={bleedRef}
        onPanStart={cfg.mobile ? onPanStart : undefined}
        onPan={cfg.mobile ? onPan : undefined}
        onPanEnd={cfg.mobile ? onPanEnd : undefined}
        className="relative left-1/2 mt-4 w-screen -translate-x-1/2 overflow-hidden md:mt-8"
        data-paused={inView ? undefined : ""}
        style={{ height: cfg.stageH, touchAction: cfg.mobile ? "pan-y" : "auto" }}
      >
        {ARC_ITEMS.map((item, i) => (
          <ArcCard
            key={item.name}
            item={item}
            i={i}
            total={total}
            progress={progress}
            spin={spin}
            cfg={cfg}
            raised={hovered === i}
            onHover={setHovered}
            onOpen={(id, name) => {
              if (dragged.current) return; // it was a swipe, not a tap
              onOpen(id, name);
            }}
          />
        ))}

        <Hub r={cfg.hubR} drop={cfg.hubDrop} y={hubY} opacity={hubOpacity} />
      </motion.div>

      {/* Mobile hint */}
      {cfg.mobile && (
        <p className="relative z-10 mt-3 text-center font-mono text-[10px] uppercase tracking-[0.22em] text-white/60">
          ← Swipe to explore · tap to open →
        </p>
      )}
    </div>
  );
}

/* ---------------------------------------------------------
 * Hub: the centre of the wheel. Only its top half is visible.
 * Uses the site's noise background (.bg-grain).
 * A label sits at the top with a slowly turning ring of text.
 * --------------------------------------------------------- */
function Hub({ r, drop, y, opacity }: { r: number; drop: number; y: MotionValue<number>; opacity: MotionValue<number> }) {
  const ringR = Math.max(20, r - 22);
  const circumference = 2 * Math.PI * ringR;
  // Repeat the ring text enough times to go all the way round
  const fontSize = Math.max(10, Math.min(14, r * 0.07));
  const repeats = Math.max(2, Math.round(circumference / (ARC.hubRing.length * fontSize * 0.62)));

  return (
    <motion.div
      style={{ width: r * 2, height: r * 2, marginLeft: -r, bottom: -r - drop, y, opacity, willChange: "transform, opacity" }}
      className="bg-grain pointer-events-none absolute left-1/2 z-[60] rounded-full border border-white/10"
    >
      {/* Ring turns with a CSS animation (runs on the GPU, not in JavaScript) */}
      <svg
        viewBox={`0 0 ${r * 2} ${r * 2}`}
        className="arc-ring absolute inset-0 h-full w-full"
        style={{ animationDuration: `${ARC.ringSeconds}s` }}
        aria-hidden
      >
        <defs>
          <path
            id="hub-ring"
            d={`M ${r} ${r} m -${ringR} 0 a ${ringR} ${ringR} 0 1 1 ${ringR * 2} 0 a ${ringR} ${ringR} 0 1 1 -${ringR * 2} 0`}
          />
        </defs>
        <text
          fill="rgba(255,255,255,0.35)"
          style={{ fontSize, letterSpacing: "0.25em" }}
          className="font-mono uppercase"
        >
          <textPath href="#hub-ring" textLength={circumference} lengthAdjust="spacing">
            {ARC.hubRing.repeat(repeats)}
          </textPath>
        </text>
      </svg>

      {/* Inner ring + label at the top of the visible half */}
      <div className="absolute inset-[14%] rounded-full border border-white/[0.06]" />
      <div className="absolute inset-x-0 flex flex-col items-center" style={{ top: Math.min(r * 0.2, 90) }}>
        <span className="mb-1 h-0 w-0 border-x-[5px] border-b-[7px] border-x-transparent border-b-[#E1000F]" />
        <span className="font-display text-white" style={{ fontSize: Math.max(18, Math.min(40, r * 0.1)) }}>
          {ARC.hubLabel}
        </span>
      </div>
    </motion.div>
  );
}

/* ---------------------------------------------------------
 * One card. It stands on the hub rim and rotates around the
 * wheel centre (transform-origin = wheel centre).
 * --------------------------------------------------------- */
function ArcCard({
  item,
  i,
  total,
  progress,
  spin,
  cfg,
  raised,
  onHover,
  onOpen,
}: {
  item: ArcItem;
  i: number;
  total: number;
  progress: MotionValue<number>;
  spin: MotionValue<number>;
  cfg: Cfg;
  raised: boolean;
  onHover: (i: number | null) => void;
  onOpen: (categoryId: string, name: string) => void;
}) {
  const { playHoverSound, playShutterSound } = useSound();
  // Image missing or failed to load → show the "more gear soon" design
  const [missing, setMissing] = useState(!item.img);
  const isMobile = cfg.mobile;

  const offset = i - (total - 1) / 2;
  // Fan angle from the scroll-in animation, plus the mobile swipe spin
  const rotate = useTransform(() => {
    const t = progress.get();
    return offset * (ARC.startSpread + (cfg.spread - ARC.startSpread) * t) + spin.get() * t;
  });
  // Whichever card is nearest the middle (after a swipe) sits on top
  const z = useTransform(() => 20 - Math.round(Math.abs(offset + spin.get() / cfg.spread)));
  const y = useTransform(progress, [0, 1], [cfg.lift + Math.abs(offset) * 12, 0]);
  const opacity = useTransform(progress, [0, 0.25], [0, 1]);

  return (
    <motion.div
      className="absolute left-1/2"
      style={{
        width: cfg.cardW,
        height: cfg.cardH,
        marginLeft: -cfg.cardW / 2,
        // card bottom sits on the hub rim (tucked SINK px behind it)
        bottom: cfg.hubR - cfg.hubDrop - SINK,
        transformOrigin: `50% ${cfg.pivot}px`,
        rotate,
        y,
        opacity,
        // Centre cards on top; a hovered card above everything
        zIndex: raised ? 50 : z,
        // Own GPU layer: moving the card never forces a redraw
        willChange: "transform",
      }}
    >
      {/* Idle float: CSS animation on its own GPU layer (no JavaScript per frame).
          Each card bobs gently on its own timing. */}
      <div
        className="arc-float h-full w-full"
        style={
          {
            "--float-y": `${-ARC.floatY}px`,
            "--float-tilt": `${offset >= 0 ? 0.8 : -0.8}deg`,
            animationDuration: `${ARC.floatDuration + (i % 3) * 0.6}s`,
            animationDelay: `${i * 0.45}s`,
          } as React.CSSProperties
        }
      >
        <motion.button
          type="button"
          draggable={false}
          aria-label={`${item.name} – view gear`}
          onHoverStart={() => {
            if (isMobile) return;
            onHover(i);
            playHoverSound();
          }}
          onHoverEnd={() => onHover(null)}
          onFocus={() => onHover(i)}
          onBlur={() => onHover(null)}
          onClick={() => {
            playShutterSound();
            onOpen(item.category, item.name);
          }}
          whileHover={
            isMobile
              ? undefined
              : { y: ARC.hoverY, scale: 1.06, rotate: -offset * cfg.spread * ARC.straighten }
          }
          whileTap={{ scale: 0.97 }}
          transition={{ type: "spring", stiffness: 300, damping: 20 }}
          className="group relative block h-full w-full cursor-pointer overflow-hidden rounded-[22px] border border-white/10 bg-[#131115] text-left shadow-[0_12px_24px_-12px_rgba(0,0,0,0.9)] outline-none focus-visible:border-[#E1000F] md:rounded-3xl"
        >
          {/* Dark tile with a red glow (shows if the photo can't load) */}
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_42%,rgba(225,0,15,0.2),transparent_62%),linear-gradient(180deg,#151011,#090909)]" />
          {missing ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 pb-10">
              <span className="flex h-12 w-12 items-center justify-center rounded-full border border-dashed border-white/25 font-display text-2xl text-white/60 sm:h-16 sm:w-16 sm:text-3xl">
                +
              </span>
              <span className="font-mono text-[8px] uppercase tracking-[0.25em] text-white/40 sm:text-[10px]">
                More gear soon
              </span>
            </div>
          ) : (
            <Image
              src={item.img!}
              alt={item.name}
              fill
              draggable={false}
              sizes={`${cfg.cardW}px`}
              onError={() => setMissing(true)}
              className="object-cover transition duration-500 group-hover:scale-105"
            />
          )}
          {/* Dark fade at the bottom so the name reads over any photo */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-2.5 sm:p-5">
            <p className="font-mono text-[8px] uppercase tracking-widest text-[#E1000F] sm:text-[11px]">
              {String(i + 1).padStart(2, "0")}
            </p>
            <h3 className="font-display text-lg leading-none text-white sm:text-4xl">
              {item.name}
            </h3>
          </div>
        </motion.button>
      </div>
    </motion.div>
  );
}