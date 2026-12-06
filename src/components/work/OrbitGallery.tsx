"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { Pause, Play, X } from "lucide-react";
import FilmGrain from "@/components/fx/FilmGrain";
import RedSpotlight from "@/components/fx/RedSpotlight";
import CustomCursor from "@/components/fx/CustomCursor";
import { CATEGORIES, type WorkCategory, type WorkItem } from "@/data/work";
import CaseCard, { GhostCard, pad } from "@/components/work/CaseCard";
import CaseDetail, { type Pose } from "@/components/work/CaseDetail";

/* ---------------------------------------------------------------------------
 * VORTEX  (/work/<category>)
 *
 * A real 3D tunnel: the project cards sit on a spiral (helix) that runs deep
 * into the screen, from z = +400px (behind you) to z = -2500px (the light).
 * The camera travels along Z:
 *   - wheel / trackpad / drag / swipe push it forward or back with momentum
 *   - when you let go it keeps drifting slowly (pause with the round button)
 *   - it loops forever: after the last project comes the first again
 *   - the mouse tilts the vanishing point (camera look-at)
 *   - hovering a card lifts it and pauses the drift
 *   - clicking a card flies it to the front, then opens it (CaseDetail)
 * Far cards are small, dark and slightly blurred (fog); they sharpen and grow
 * as they spiral out towards you.
 *
 * Built to stay light on phones:
 * - only transform / opacity per frame (blur is desktop-only and quantised)
 * - the loop sleeps while a project is open or the tab is hidden
 * - "reduce motion" turns off the drift
 * - a 0px / tiny screen is ignored (that used to freeze the home wheel)
 * ------------------------------------------------------------------------- */

/* ===== CONFIG ===== */
const SLOTS_MIN = 14; // cards in the tunnel (projects repeat to fill it)
const SLOTS_MAX = 28;
const Z_NEAR = 400; // px: closest a card gets (just behind the camera)
const Z_FAR = 2500; // px: deepest point (the vanishing point)
const TURN = 0.7; // radians the spiral turns between neighbouring cards
const FRICTION = 2.4; // momentum damping (higher = stops sooner)
const WHEEL_PX = 100; // wheel distance that pushes ~1 card
const DRAG_PX = 150; // drag distance for 1 card
const DRIFT = 0.22; // auto-drift speed (cards / second)
const DRIFT_DELAY = 1600; // ms after you stop before auto-drift resumes
const LOOK = 4; // how far the vanishing point tilts with the mouse (deg)
const TICKS = 20; // ruler ticks, bottom-right

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const smooth = (t: number) => {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
};
const mod = (v: number, n: number) => ((v % n) + n) % n;

const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

interface Geo {
  cardW: number;
  cardH: number;
  R: number; // radius of the spiral (px, at z = 0)
  persp: number; // CSS perspective (px)
  a0: number; // where the front card sits on the spiral (radians)
  oy: number; // vertical nudge of the whole spiral (px)
  blur: boolean; // depth blur (desktop only)
}

function computeGeo(w: number, h: number): Geo {
  if (w < 768) {
    const cardW = clamp(Math.min(w * 0.46, h * 0.28), 140, 260);

    return { cardW, cardH: cardW * 0.75, R: Math.min(w * 0.38, h * 0.26), persp: 800, a0: 2.05, oy: -h * 0.06, blur: false };
  }

  const cardW = clamp(Math.min(w * 0.27, h * 0.48), 260, 440);

  return { cardW, cardH: cardW * 0.75, R: Math.min(w * 0.3, h * 0.46), persp: 1100, a0: 2.95, oy: 0, blur: w >= 1024 };
}

export default function OrbitGallery({ category }: { category: WorkCategory }) {
  const items = category.items;
  const count = items.length;
  const slots = count === 0 ? SLOTS_MIN : Math.min(SLOTS_MAX, Math.max(count, count * Math.ceil(SLOTS_MIN / count)));
  const spacing = (Z_NEAR + Z_FAR) / slots; // Z distance between neighbouring cards
  const dNear = Z_NEAR / spacing; // cards closer than this are behind the camera

  const stageRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);
  const markerRef = useRef<HTMLSpanElement>(null);
  const slotRefs = useRef<(HTMLDivElement | null)[]>([]);
  const fogRefs = useRef<(HTMLDivElement | null)[]>([]);
  const geoRef = useRef<Geo>(computeGeo(1440, 900));

  // all animation state lives in a ref: frames never go through React
  const m = useRef({
    pos: 0, // camera position along the tunnel, in cards (never wraps)
    vel: 0, // cards / second
    flyTo: null as number | null, // glide target (click / index)
    onArrive: null as null | (() => void),
    mx: 0, // smoothed mouse -1..1
    my: 0,
    tmx: 0,
    tmy: 0,
    hover: 0, // cards under the mouse
    lastInput: 0,
    drag: false,
    dragMoved: false,
    dragY: 0,
    dragX: 0,
    dragT: 0,
    dragVel: 0,
    paused: false, // a project is open
    hidden: -1, // slot hidden while its project is open
    auto: true, // auto-drift on
    reduce: false,
    raf: 0,
    last: 0,
  });

  const [active, setActive] = useState(0);
  const activeRef = useRef(0);
  const [auto, setAuto] = useState(true);
  const [indexOpen, setIndexOpen] = useState(false);
  const [detail, setDetail] = useState<{ index: number; from: Pose | null } | null>(null);
  const detailIndex = useRef(0);
  const indexOpenRef = useRef(false);

  /** loop distance of slot k from the camera: 0 = front card, + = deeper, - = behind you */
  const depthOf = useCallback(
    (k: number, pos: number) => mod(k - pos + dNear, slots) - dNear,
    [dNear, slots],
  );

  /* -- draw one frame -- */
  const render = useCallback(() => {
    const s = m.current;
    const g = geoRef.current;

    // the camera looks towards the mouse: tilt the whole world
    if (worldRef.current) {
      worldRef.current.style.transform = `rotateY(${(s.mx * LOOK).toFixed(3)}deg) rotateX(${(-s.my * LOOK * 0.7).toFixed(3)}deg)`;
    }

    if (glowRef.current) {
      glowRef.current.style.transform = `translate3d(${(s.mx * 18).toFixed(1)}px, ${(s.my * 14).toFixed(1)}px, 0)`;
    }

    for (let k = 0; k < slots; k++) {
      const el = slotRefs.current[k];

      if (!el) continue;

      const d = depthOf(k, s.pos);
      // fade in at the far end, fade out as it passes the camera
      const opacity = Math.min(1 - smooth((d - (slots - dNear - 2.2)) / 2), 1 - smooth((-d - 0.35) / (dNear - 0.6)));

      if (k === s.hidden || opacity <= 0.01) {
        if (el.style.visibility !== "hidden") el.style.visibility = "hidden";
        continue;
      }

      const a = g.a0 - d * TURN; // the spiral
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      const z = -d * spacing;

      el.style.transform = `translate3d(${(cos * g.R).toFixed(1)}px, ${(sin * g.R + g.oy).toFixed(1)}px, ${z.toFixed(1)}px) rotateY(${(
        -cos * 30
      ).toFixed(2)}deg) rotateX(${(sin * 26).toFixed(2)}deg) rotate(${(cos * sin * 22).toFixed(2)}deg)`;
      el.style.opacity = opacity.toFixed(3);
      el.style.pointerEvents = opacity > 0.55 && d > -0.6 ? "auto" : "none";

      if (el.style.visibility !== "visible") el.style.visibility = "visible";

      // fog: deeper = darker (+ a little blur on big screens, in whole pixels so it rarely changes)
      const fog = fogRefs.current[k];

      if (fog) fog.style.opacity = (smooth((d - 0.8) / 8) * 0.78).toFixed(3);

      if (g.blur) {
        const b = `blur(${Math.round(clamp((d - 4) / 2.2, 0, 3))}px)`;

        if (el.style.filter !== b) el.style.filter = b;
      }
    }

    // ruler marker
    if (markerRef.current && count) {
      markerRef.current.style.left = `${((mod(s.pos, count) / count) * 100).toFixed(2)}%`;
    }

    const idx = count ? mod(Math.round(s.pos), count) : 0;

    if (idx !== activeRef.current) {
      activeRef.current = idx;
      setActive(idx);
    }
  }, [count, depthOf, dNear, slots, spacing]);

  /* -- the loop: momentum, drift, glide, mouse look -- */
  const tick = useRef<(now: number) => void>(() => {});

  useEffect(() => {
    tick.current = (now: number) => {
      const s = m.current;
      const dt = s.last ? Math.min(0.05, (now - s.last) / 1000) : 1 / 60;

      s.last = now;

      if (!s.paused && !document.hidden) {
        s.mx += (s.tmx - s.mx) * (1 - Math.exp(-dt * 4));
        s.my += (s.tmy - s.my) * (1 - Math.exp(-dt * 4));

        if (s.flyTo !== null) {
          // glide a clicked card to the front
          s.pos += (s.flyTo - s.pos) * (1 - Math.exp(-dt * 6));
          s.vel = 0;

          if (Math.abs(s.flyTo - s.pos) < 0.003) {
            s.pos = s.flyTo;
            s.flyTo = null;

            const cb = s.onArrive;

            s.onArrive = null;
            cb?.();
          }
        } else if (!s.drag) {
          const drifting = s.auto && !s.reduce && s.hover === 0 && now - s.lastInput > DRIFT_DELAY;
          const cruise = drifting ? DRIFT : 0;

          // momentum fades towards the cruise speed
          s.vel += (cruise - s.vel) * (1 - Math.exp(-dt * FRICTION));
          s.pos += s.vel * dt;

          // when nothing pushes, settle softly on the nearest card
          if (!drifting && Math.abs(s.vel) < 0.35) s.pos += (Math.round(s.pos) - s.pos) * (1 - Math.exp(-dt * 5));
        }

        render();
      }

      s.raf = s.paused || document.hidden ? 0 : requestAnimationFrame((n) => tick.current(n));

      if (!s.raf) s.last = 0;
    };
  }, [render]);

  const kick = useCallback(() => {
    const s = m.current;

    if (!s.raf && !s.paused) s.raf = requestAnimationFrame((n) => tick.current(n));
  }, []);

  /* -- size everything to the screen -- */
  const applyLayout = useCallback(() => {
    const stage = stageRef.current;

    if (!stage) return;

    // no real size yet (hidden / DevTools resizing): keep the last layout
    if (stage.clientWidth < 50 || stage.clientHeight < 50) return;

    const g = computeGeo(stage.clientWidth, stage.clientHeight);

    geoRef.current = g;
    stage.style.perspective = `${g.persp}px`;

    slotRefs.current.forEach((el) => {
      if (!el) return;

      el.style.width = `${g.cardW}px`;
      el.style.height = `${g.cardH}px`;
      el.style.marginLeft = `${-g.cardW / 2}px`;
      el.style.marginTop = `${-g.cardH / 2}px`;
      el.style.fontSize = `${(g.cardW * 0.055).toFixed(2)}px`; // the card scales with this
      if (!g.blur) el.style.filter = "";
    });

    render();
  }, [render]);

  useIsoLayoutEffect(() => {
    const s = m.current;

    s.reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    s.auto = !s.reduce;
    setAuto(s.auto);
    applyLayout();
    kick();
  }, [applyLayout, kick]);

  /** glide so project slot `k` comes to the front */
  const flyToSlot = useCallback(
    (k: number, onArrive?: () => void) => {
      const s = m.current;
      let d = mod(k - s.pos, slots);

      if (d > slots / 2) d -= slots;

      s.flyTo = Math.round(s.pos + d);
      s.onArrive = onArrive ?? null;
      s.lastInput = performance.now();
      kick();
    },
    [kick, slots],
  );

  /** glide the short way round to project number `i` */
  const flyToProject = useCallback(
    (i: number) => {
      const s = m.current;
      const cur = mod(Math.round(s.pos), count);
      let step = mod(i - cur, count);

      if (step > count / 2) step -= count;

      s.flyTo = Math.round(s.pos) + step;
      s.onArrive = null;
      s.lastInput = performance.now();
      kick();
    },
    [count, kick],
  );

  /* -- detail view -- */
  const poseOfSlot = useCallback((k: number): Pose | null => {
    const el = slotRefs.current[k];

    if (!el) return null;

    const r = el.getBoundingClientRect();

    return { cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: r.width, rot: 0 };
  }, []);

  const openDetail = useCallback(
    (k: number) => {
      const s = m.current;
      const from = poseOfSlot(k);

      s.paused = true;
      s.hidden = k;
      s.vel = 0;
      render();
      detailIndex.current = k % count;
      setDetail({ index: k % count, from });
    },
    [count, poseOfSlot, render],
  );

  const onCardClick = (e: MouseEvent, k: number) => {
    e.preventDefault();

    const s = m.current;

    if (!count || detail || s.dragMoved) return;

    if (Math.abs(depthOf(k, s.pos)) < 0.12) openDetail(k);
    else flyToSlot(k, () => openDetail(k));
  };

  const getPose = useCallback(
    () => {
      const s = m.current;

      return poseOfSlot(mod(Math.round(s.pos), slots));
    },
    [poseOfSlot, slots],
  );

  const changeDetail = useCallback(
    (index: number) => {
      const s = m.current;
      let step = mod(index - detailIndex.current, count);

      if (step > count / 2) step -= count;

      detailIndex.current = index;
      s.pos = Math.round(s.pos) + step;
      s.hidden = mod(s.pos, slots);
      render();
      setDetail((cur) => (cur ? { ...cur, index } : cur));
    },
    [count, render, slots],
  );

  const closeDetail = useCallback(() => {
    const s = m.current;

    s.hidden = -1;
    s.paused = false;
    s.lastInput = performance.now();
    render();
    kick();
    setDetail(null);
  }, [kick, render]);

  /* -- input -- */
  useEffect(() => {
    const stage = stageRef.current;
    const s = m.current;

    if (!stage) return;

    const blocked = () => s.paused || indexOpenRef.current;

    const onWheel = (e: WheelEvent) => {
      if (blocked()) return; // open project / index scroll normally

      e.preventDefault();

      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerHeight : 1;
      const delta = (Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX) * unit;

      s.flyTo = null;
      s.vel = clamp(s.vel + (clamp(delta, -150, 150) / WHEEL_PX) * 1.9, -14, 14);
      s.lastInput = performance.now();
      kick();
    };

    const onDown = (e: PointerEvent) => {
      if (blocked() || e.button !== 0) return;

      s.drag = true;
      s.dragMoved = false;
      s.dragY = e.clientY;
      s.dragX = e.clientX;
      s.dragT = performance.now();
      s.dragVel = 0;
      s.flyTo = null;
      s.vel = 0;
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "mouse") {
        s.tmx = clamp((e.clientX / window.innerWidth - 0.5) * 2, -1, 1);
        s.tmy = clamp((e.clientY / window.innerHeight - 0.5) * 2, -1, 1);
      }

      if (!s.drag) return;

      const dy = s.dragY - e.clientY;
      const dx = s.dragX - e.clientX;
      const d = Math.abs(dy) >= Math.abs(dx) ? dy : dx;
      const now = performance.now();
      const cards = d / DRAG_PX;

      if (Math.abs(d) > 2) s.dragMoved = s.dragMoved || Math.hypot(dx, dy) > 6;

      s.pos += cards;
      s.dragVel = s.dragVel * 0.7 + (cards / Math.max(0.001, (now - s.dragT) / 1000)) * 0.3; // cards / s
      s.dragY = e.clientY;
      s.dragX = e.clientX;
      s.dragT = now;
      s.lastInput = now;
      kick();
    };

    const onUp = () => {
      if (!s.drag) return;

      s.drag = false;
      // a flick keeps going (momentum)
      if (performance.now() - s.dragT < 90) s.vel = clamp(s.dragVel, -12, 12);
      s.lastInput = performance.now();
      // let the click handler see dragMoved first, then reset it
      window.setTimeout(() => {
        s.dragMoved = false;
      }, 0);
      kick();
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && indexOpenRef.current) {
        setIndexOpen(false);
        return;
      }

      if (blocked()) return;

      const front = mod(Math.round(s.pos), slots);

      if (["ArrowDown", "ArrowRight", "PageDown"].includes(e.key)) {
        e.preventDefault();
        flyToSlot(front + 1);
      } else if (["ArrowUp", "ArrowLeft", "PageUp"].includes(e.key)) {
        e.preventDefault();
        flyToSlot(front - 1);
      } else if (e.key === "Enter" && count) {
        openDetail(front);
      }
    };

    const onLeave = () => {
      s.tmx = 0;
      s.tmy = 0;
    };
    const onVisible = () => {
      if (!document.hidden) kick();
    };

    window.addEventListener("wheel", onWheel, { passive: false });
    stage.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    window.addEventListener("keydown", onKey);
    document.documentElement.addEventListener("mouseleave", onLeave);
    document.addEventListener("visibilitychange", onVisible);

    const observer = new ResizeObserver(applyLayout);

    observer.observe(stage);

    // this page is one full screen: the page itself never scrolls
    const html = document.documentElement;
    const prevOverflow = html.style.overflow;
    const prevOverscroll = html.style.overscrollBehavior;

    html.style.overflow = "hidden";
    html.style.overscrollBehavior = "none";

    return () => {
      window.removeEventListener("wheel", onWheel);
      stage.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      window.removeEventListener("keydown", onKey);
      document.documentElement.removeEventListener("mouseleave", onLeave);
      document.removeEventListener("visibilitychange", onVisible);
      observer.disconnect();
      cancelAnimationFrame(s.raf);
      s.raf = 0;
      html.style.overflow = prevOverflow;
      html.style.overscrollBehavior = prevOverscroll;
    };
  }, [applyLayout, count, flyToSlot, kick, openDetail, slots]);

  useEffect(() => {
    indexOpenRef.current = indexOpen;
  }, [indexOpen]);

  const toggleAuto = () => {
    const s = m.current;

    s.auto = !s.auto;
    s.lastInput = 0;
    setAuto(s.auto);
    kick();
  };

  /* -- HUD text -- */
  const current: WorkItem | undefined = items[active];
  const bigTitle = current ? (current.client ?? current.title) : category.title;
  const lead = current ? (current.headline ?? current.subtitle) : "Projects coming soon";
  const tags = current
    ? [...(current.role?.split(/\s*,\s*/) ?? []), current.year && !lead.includes(current.year) ? current.year : ""]
        .filter(Boolean)
        .join(" · ")
    : "";

  return (
    <>
      <FilmGrain />
      <RedSpotlight />
      <CustomCursor />

      <main className="relative bg-[#0B0B0C] text-white">
        <div
          ref={stageRef}
          role="region"
          aria-label={`${category.title} projects`}
          className="relative isolate h-[100svh] w-full cursor-grab touch-none select-none overflow-hidden active:cursor-grabbing"
          style={{ perspective: "1100px", perspectiveOrigin: "54% 50%" }}
        >
          {/* atmosphere: the light at the vanishing point, faint rays and orbit lines */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0">
            <div ref={glowRef} className="absolute inset-0">
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_54%_50%,rgba(255,255,255,0.14)_0%,rgba(11,11,12,0)_45%)]" />
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_54%_50%,rgba(229,9,20,0.16)_0%,rgba(229,9,20,0.04)_30%,transparent_60%)]" />
              <div className="absolute left-[54%] top-1/2">
                <div className="orbit-rays absolute size-[170vmax] -translate-x-1/2 -translate-y-1/2 rounded-full" />
                {[30, 58, 92, 136, 190].map((s) => (
                  <div
                    key={s}
                    className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/[0.06]"
                    style={{ width: `${s}vmin`, height: `${s}vmin` }}
                  />
                ))}
                <div className="orbit-core absolute size-[14vmin] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,#fff,rgba(255,236,240,0.85)_22%,rgba(255,140,160,0.35)_55%,transparent)]" />
                <div className="absolute h-px w-[60vmin] -translate-x-1/2 -translate-y-1/2 bg-[linear-gradient(90deg,transparent,rgba(255,220,225,0.55),transparent)]" />
              </div>
            </div>
          </div>

          {/* the 3D world: everything in here shares one perspective */}
          <div
            ref={worldRef}
            className="pointer-events-none absolute inset-0"
            style={{ transformStyle: "preserve-3d", transformOrigin: "54% 50%" }}
          >
            {Array.from({ length: slots }, (_, k) => {
              const item = count ? items[k % count] : null;

              return (
                <div
                  key={k}
                  ref={(el) => {
                    slotRefs.current[k] = el;
                  }}
                  className="vortex-slot absolute left-[54%] top-1/2 will-change-transform"
                  style={{ opacity: 0, visibility: "hidden", width: 300, height: 225, fontSize: 16 }}
                  onPointerEnter={() => {
                    m.current.hover += 1;
                  }}
                  onPointerLeave={() => {
                    m.current.hover = Math.max(0, m.current.hover - 1);
                  }}
                >
                  <div className="vortex-lift relative h-full w-full">
                    {item ? (
                      <a
                        href={`#${item.id}`}
                        onClick={(e) => onCardClick(e, k)}
                        aria-hidden={k >= count ? true : undefined}
                        tabIndex={k >= count ? -1 : undefined}
                        aria-label={`Open ${item.client ?? item.title}`}
                        draggable={false}
                        className="group block h-full w-full rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-[#E50914]"
                      >
                        <CaseCard item={item} index={k % count} sizes="(min-width:768px) 460px, 300px" />

                        {/* hover: "● Title  View" */}
                        <span className="pointer-events-none absolute left-1/2 top-[60%] flex -translate-x-1/2 items-center gap-[0.45em] whitespace-nowrap rounded-full bg-white/90 py-[0.35em] pl-[0.55em] pr-[0.75em] text-[0.62em] font-semibold text-black opacity-0 shadow-lg transition-opacity duration-200 [@media(hover:hover)]:group-hover:opacity-100">
                          <span className="size-[0.7em] rounded-full bg-[#E50914]" />
                          {item.client ?? item.title}
                          <span className="font-normal text-black/50">View</span>
                        </span>
                      </a>
                    ) : (
                      <GhostCard index={k} />
                    )}

                    {/* depth fog (cheaper than a filter) */}
                    <div
                      ref={(el) => {
                        fogRefs.current[k] = el;
                      }}
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 rounded-[0.9em] bg-[#0B0B0C]"
                      style={{ opacity: 0 }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* soft fades under the HUD so the text stays readable */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-20 h-28 bg-gradient-to-b from-[#0B0B0C]/85 to-transparent" />
          <div aria-hidden="true" className="pointer-events-none absolute bottom-0 left-0 z-20 h-[38%] w-full bg-gradient-to-t from-[#0B0B0C]/90 via-[#0B0B0C]/35 to-transparent sm:w-[60%] sm:bg-[radial-gradient(ellipse_at_bottom_left,rgba(11,11,12,0.85),transparent_70%)]" />

          {/* HUD: top-left brand */}
          <header className="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-start justify-between gap-3 px-4 pt-5 sm:gap-4 sm:px-8 sm:pt-6">
            <Link href="/" className="pointer-events-auto block min-w-0 leading-none">
              <span className="block truncate font-display text-lg uppercase tracking-wide text-white sm:text-[1.7rem]">
                Onset Production<sup className="ml-0.5 align-super text-[0.45em]">®</sup>
              </span>
              <span className="mt-1 block truncate text-[11px] text-neutral-400 sm:text-xs">Film production &amp; cinema gear rental</span>
            </Link>

            {/* HUD: top-right nav */}
            <nav className="pointer-events-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={toggleAuto}
                aria-pressed={auto}
                aria-label={auto ? "Pause auto-drift" : "Start auto-drift"}
                className="grid size-8 shrink-0 place-items-center rounded-full bg-white/10 text-white backdrop-blur-md transition hover:bg-white/20 sm:size-9"
              >
                {auto ? <Pause className="size-3.5" fill="currentColor" /> : <Play className="size-3.5" fill="currentColor" />}
              </button>
              <button
                type="button"
                onClick={() => setIndexOpen(true)}
                className="shrink-0 rounded-full bg-white/10 px-2.5 py-1.5 text-[13px] font-medium text-white backdrop-blur-md transition hover:bg-white/20 sm:px-4 sm:text-sm"
              >
                Index<sup className="ml-0.5 text-[0.65em] text-neutral-400">{count}</sup>
              </button>
              <Link
                href="/#contact"
                className="shrink-0 rounded-full bg-white px-2.5 py-1.5 text-[13px] font-medium text-black transition hover:bg-[#E50914] hover:text-white sm:px-4 sm:text-sm"
              >
                Contact
              </Link>
            </nav>
          </header>

          {/* HUD: bottom-left active project */}
          <div className="pointer-events-none absolute bottom-[max(1.75rem,env(safe-area-inset-bottom))] left-5 right-5 z-30 sm:bottom-9 sm:left-8 sm:right-auto sm:max-w-[52vw]">
            <p className="font-mono text-xs text-neutral-400">
              {count > 0 && (
                <>
                  <span className="text-white">{pad(active + 1)}</span> / {pad(count)}
                  <span className="mx-2 text-neutral-600">·</span>
                </>
              )}
              <span className="uppercase tracking-[0.15em]">{category.title}</span>
            </p>
            <div key={active} className="orbit-title-in">
              <h1 className="mt-1.5 flex items-center gap-3 font-display text-5xl uppercase leading-none tracking-tight text-white md:text-7xl">
                <span className="size-[0.22em] shrink-0 rounded-full bg-[#E50914] shadow-[0_0_0.4em_rgba(229,9,20,0.8)]" />
                <span className="line-clamp-2 break-words">{bigTitle}</span>
              </h1>
              <p className="mt-2 truncate text-sm">
                <span className="font-semibold text-white">{lead}</span>
                {tags && <span className="text-neutral-400"> · {tags}</span>}
              </p>
            </div>
          </div>

          {/* HUD: bottom-right ruler */}
          {count > 1 && (
            <div className="pointer-events-none absolute bottom-9 right-8 z-30 hidden w-[190px] sm:block" aria-hidden="true">
              <div className="relative flex h-5 items-end justify-between">
                {Array.from({ length: TICKS }, (_, i) => (
                  <span key={i} className={`w-px bg-white/25 ${i % 5 === 0 ? "h-3" : "h-2"}`} />
                ))}
                <span ref={markerRef} className="absolute bottom-0 h-5 w-[2px] -translate-x-1/2 rounded-full bg-[#E50914] shadow-[0_0_8px_rgba(229,9,20,0.9)]" />
              </div>
              <div className="mt-1.5 h-px w-full bg-white/10" />
            </div>
          )}

          {/* keyboard / screen-reader list (the tunnel itself is visual) */}
          <ul className="sr-only">
            {items.map((it, k) => (
              <li key={it.id}>
                <button type="button" onClick={(e) => onCardClick(e, k)}>
                  Open {it.client ?? it.title}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </main>

      {indexOpen && (
        <IndexOverlay
          category={category}
          active={active}
          onPick={(i) => {
            setIndexOpen(false);
            flyToProject(i);
          }}
          onClose={() => setIndexOpen(false)}
        />
      )}

      {detail && (
        <CaseDetail
          category={category}
          index={detail.index}
          from={detail.from}
          getPose={getPose}
          onIndexChange={changeDetail}
          onClosed={closeDetail}
        />
      )}
    </>
  );
}

/** "Index": every project of this category in a grid, plus the other categories */
function IndexOverlay({
  category,
  active,
  onPick,
  onClose,
}: {
  category: WorkCategory;
  active: number;
  onPick: (i: number) => void;
  onClose: () => void;
}) {
  return (
    <div role="dialog" aria-modal="true" aria-label={`${category.title} index`} className="vortex-index fixed inset-0 z-[4000] overflow-y-auto bg-[#0B0B0C]/95 text-white">
      <div className="mx-auto max-w-6xl px-5 pb-16 pt-6 sm:px-8">
        <div className="flex items-center justify-between gap-4">
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-neutral-400">
            Index · {category.title} · {pad(category.items.length)}
          </p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close index"
            className="grid size-9 place-items-center rounded-full bg-white/10 transition hover:bg-white/20"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* other categories */}
        <nav className="mt-6 flex flex-wrap gap-2">
          {CATEGORIES.map((c) => (
            <Link
              key={c.slug}
              href={`/work/${c.slug}`}
              className={`rounded-full px-4 py-1.5 text-sm transition ${
                c.slug === category.slug ? "bg-white text-black" : "bg-white/10 text-white hover:bg-white/20"
              }`}
            >
              {c.title}
              <sup className="ml-0.5 text-[0.65em] opacity-60">{c.items.length}</sup>
            </Link>
          ))}
        </nav>

        {category.items.length === 0 ? (
          <p className="mt-16 text-center font-mono text-sm uppercase tracking-[0.2em] text-neutral-500">Projects coming soon</p>
        ) : (
          <ul className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {category.items.map((it, i) => (
              <li key={it.id} className="case-rise" style={{ animationDelay: `${i * 30}ms` }}>
                <button type="button" onClick={() => onPick(i)} className="group block w-full text-left">
                  <span
                    className={`relative block aspect-[4/3] overflow-hidden rounded-2xl border bg-[#151517] ${
                      i === active ? "border-[#E50914]" : "border-white/15"
                    }`}
                  >
                    {it.posterSrc ? (
                      <Image src={it.posterSrc} alt="" fill sizes="(min-width:1024px) 25vw, 50vw" className="object-cover transition duration-500 group-hover:scale-105" />
                    ) : (
                      <span className="absolute inset-0 grid place-items-center font-mono text-xs text-neutral-500">ONSET / {pad(i + 1)}</span>
                    )}
                  </span>
                  <span className="mt-2 flex items-baseline gap-2">
                    <span className="font-mono text-[11px] text-neutral-500">{pad(i + 1)}</span>
                    <span className="truncate font-display text-xl uppercase tracking-wide">{it.client ?? it.title}</span>
                  </span>
                  <span className="block truncate text-xs text-neutral-400">{it.headline ?? it.subtitle}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}