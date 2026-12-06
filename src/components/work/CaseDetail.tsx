"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight, Play, X } from "lucide-react";
import type { WorkCategory } from "@/data/work";
import CaseCard, { pad } from "@/components/work/CaseCard";

/** Where a card sits on screen: centre point, width and tilt (degrees). */
export interface Pose {
  cx: number;
  cy: number;
  w: number;
  rot: number;
}

interface CaseDetailProps {
  category: WorkCategory;
  index: number;
  /** where the clicked card was in the orbit (the card flies out from here) */
  from: Pose | null;
  /** where a card sits in the orbit right now (the card flies back here on close) */
  getPose: (index: number) => Pose | null;
  onIndexChange: (index: number) => void;
  onClosed: () => void;
}

const OPEN_MS = 950;
const CLOSE_MS = 620;
const PERSP = "perspective(1200px)";
const SWING = 32; // deg: the card swings in from its angle in the orbit
const OPEN_EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
const CLOSE_EASE = "cubic-bezier(0.65, 0, 0.35, 1)";

/** transform that puts the (un-transformed) element `el` exactly on `pose` */
function poseTransform(el: HTMLElement, pose: Pose) {
  const r = el.getBoundingClientRect();
  const dx = pose.cx - (r.left + r.width / 2);
  const dy = pose.cy - (r.top + r.height / 2);
  const s = pose.w / r.width;

  return `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) rotate(${pose.rot.toFixed(2)}deg) scale(${s.toFixed(4)})`;
}

export default function CaseDetail({ category, index, from, getPose, onIndexChange, onClosed }: CaseDetailProps) {
  const items = category.items;
  const item = items[index];
  const total = items.length;

  const rootRef = useRef<HTMLDivElement>(null);
  const veilRef = useRef<HTMLDivElement>(null); // circle wipe from the clicked card
  const cardRef = useRef<HTMLDivElement>(null); // fly in / out (FLIP)
  const swapRef = useRef<HTMLDivElement>(null); // slide when switching project
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const prevIndex = useRef(index);
  const [closing, setClosing] = useState(false);
  // which project's film is playing (-1 = none); switching project stops it automatically
  const [playingIndex, setPlayingIndex] = useState(-1);
  const playing = playingIndex === index;

  const reduce = () =>
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* -- open: the card flies from its spot in the orbit to its place here -- */
  useLayoutEffect(() => {
    const el = cardRef.current;

    if (!el || !from || reduce()) return;

    // 1. a dark circle opens out of the clicked card and covers the orbit
    veilRef.current?.animate(
      [
        { clipPath: `circle(0px at ${from.cx}px ${from.cy}px)` },
        { clipPath: `circle(150vmax at ${from.cx}px ${from.cy}px)` },
      ],
      { duration: OPEN_MS * 0.85, easing: OPEN_EASE },
    );

    // 2. the card swings out of the orbit, overshoots towards you a touch, then settles
    el.animate(
      [
        { transform: `${PERSP} ${poseTransform(el, from)} rotateY(${SWING}deg)` },
        { offset: 0.68, transform: `${PERSP} translate(0px, 0px) rotate(0deg) scale(1.035) rotateY(-4deg)` },
        { transform: `${PERSP} translate(0px, 0px) rotate(0deg) scale(1) rotateY(0deg)` },
      ],
      { duration: OPEN_MS, easing: OPEN_EASE },
    );
    // only on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    closeBtnRef.current?.focus({ preventScroll: true });
  }, []);

  /* -- switching project with prev / next: quick slide -- */
  useEffect(() => {
    const dir = Math.sign(index - prevIndex.current);

    prevIndex.current = index;

    if (!dir || !swapRef.current || reduce()) return;

    swapRef.current.animate(
      [
        { opacity: 0, transform: `translateX(${dir * 48}px) rotate(${dir * 2}deg)` },
        { opacity: 1, transform: "none" },
      ],
      { duration: 480, easing: OPEN_EASE },
    );
  }, [index]);

  /* -- close: the card flies back to where it lives in the orbit -- */
  const close = useCallback(() => {
    if (closing) return;

    setClosing(true);

    const el = cardRef.current;
    const pose = getPose(index);

    if (!el || !pose || reduce()) {
      onClosed();
      return;
    }

    // reverse: the circle closes back into the card's spot, the card swings back into the orbit
    veilRef.current?.animate(
      [
        { clipPath: `circle(150vmax at ${pose.cx}px ${pose.cy}px)` },
        { clipPath: `circle(0px at ${pose.cx}px ${pose.cy}px)` },
      ],
      { duration: CLOSE_MS, easing: CLOSE_EASE, fill: "forwards" },
    );

    const anim = el.animate(
      [
        { transform: `${PERSP} translate(0px, 0px) rotate(0deg) scale(1) rotateY(0deg)` },
        { transform: `${PERSP} ${poseTransform(el, pose)} rotateY(${SWING}deg)` },
      ],
      { duration: CLOSE_MS, easing: CLOSE_EASE, fill: "forwards" },
    );

    anim.onfinish = () => onClosed();
    anim.oncancel = () => onClosed();
  }, [closing, getPose, index, onClosed]);

  const go = useCallback(
    (dir: number) => {
      if (closing || total < 2) return;
      onIndexChange((index + dir + total) % total);
    },
    [closing, index, onIndexChange, total],
  );

  /* -- keyboard: Esc closes, arrows switch -- */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      else if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
    };

    window.addEventListener("keydown", onKey);

    return () => window.removeEventListener("keydown", onKey);
  }, [close, go]);

  if (!item) return null;

  const name = item.client ?? item.title;
  const sub = item.headline && item.headline !== name ? item.headline : item.subtitle;

  const rows = [
    { label: "Role", value: item.role },
    { label: "Channels", value: item.channels },
    { label: "Category", value: category.title },
  ].filter((r) => r.value);

  const media =
    playing && item.videoSrc ? (
      <video
        src={item.videoSrc}
        poster={item.posterSrc}
        autoPlay
        controls
        playsInline
        className="absolute inset-0 z-10 h-full w-full bg-black object-cover"
      />
    ) : undefined;

  const overlay =
    item.videoSrc && !playing ? (
      <button
        type="button"
        onClick={() => setPlayingIndex(index)}
        className="absolute inset-0 z-10 grid place-items-center bg-black/20 transition hover:bg-black/30"
        aria-label={`Play ${item.title}`}
      >
        <span className="flex items-center gap-[0.5em] rounded-full bg-white px-[0.9em] py-[0.5em] text-[0.7em] font-semibold uppercase tracking-wider text-black">
          <Play className="size-[1.1em]" fill="currentColor" /> Play film
        </span>
      </button>
    ) : null;

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label={`${name}, project ${index + 1} of ${total}`}
      className={`case-detail fixed inset-0 z-[5000] ${closing ? "is-closing" : ""}`}
    >
      {/* dark veil: the orbit stays faintly visible behind */}
      <div ref={veilRef} className="case-veil absolute inset-0 bg-[#050505]/[0.97] lg:bg-[#050505]/[0.92]" onClick={close} aria-hidden="true" />

      {/* top bar */}
      <div className="case-fade pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between px-5 pt-5 sm:px-10 sm:pt-7">
        <p className="font-display text-xl uppercase tracking-widest sm:text-2xl">
          Onset <span className="text-[#E50914]">Production</span>
        </p>
        <button
          ref={closeBtnRef}
          type="button"
          onClick={close}
          aria-label="Close project"
          className="pointer-events-auto grid size-11 place-items-center rounded-full border border-white/15 bg-black/60 text-white transition hover:border-[#E50914] hover:text-[#E50914]"
        >
          <X className="size-5" />
        </button>
      </div>

      {/* content (scrolls on small screens) */}
      <div className="relative z-10 h-full overflow-y-auto overscroll-contain" onClick={(e) => e.target === e.currentTarget && close()}>
        <div
          className="mx-auto grid min-h-full w-full max-w-[1400px] grid-cols-1 content-center items-center gap-8 px-5 pb-12 pt-24 sm:px-10 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-16 lg:py-24"
          onClick={(e) => e.target === e.currentTarget && close()}
        >
          {/* the card */}
          <div
            ref={cardRef}
            className="relative mx-auto w-full max-w-[760px] will-change-transform"
            style={{ aspectRatio: "1 / 0.78" }}
          >
            <div ref={swapRef} className="h-full w-full">
              <div className="case-float h-full w-full text-[4.9vw] sm:text-[3.4vw] lg:text-[min(2.45vw,40px)]">
                {/* soft red glow under the card */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-[12%] -z-10 rounded-full opacity-70"
                  style={{ background: "radial-gradient(closest-side, rgba(229,9,20,0.28), transparent 70%)" }}
                />
                <CaseCard item={item} index={index} media={media} overlay={overlay} sizes="(min-width:1024px) 760px, 90vw" />
                {/* a slow light sweep crosses the card as it lands (and on every project switch) */}
                <span key={index} aria-hidden="true" className="case-flash pointer-events-none absolute inset-0 overflow-hidden rounded-[0.9em]">
                  <span className="absolute inset-0" />
                </span>
              </div>
            </div>
          </div>

          {/* the info */}
          <div key={index} className="case-panel text-white">
            <p className="case-rise flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-neutral-400" style={{ animationDelay: "120ms" }}>
              <span className="size-2 rounded-full bg-[#E50914]" />
              Case {pad(index + 1)} / {pad(total)}
              {item.year ? ` · ${item.year}` : ""}
            </p>

            <h2 className="case-rise mt-3 font-display text-4xl uppercase leading-[0.9] tracking-wide sm:text-5xl lg:text-6xl" style={{ animationDelay: "180ms" }}>
              {name}
            </h2>

            {sub && (
              <p className="case-rise mt-3 text-lg font-medium text-neutral-200" style={{ animationDelay: "230ms" }}>
                {sub}
              </p>
            )}

            {item.description && (
              <p className="case-rise mt-4 max-w-md text-sm leading-relaxed text-neutral-400 sm:text-base" style={{ animationDelay: "280ms" }}>
                {item.description}
              </p>
            )}

            {item.stats && item.stats.length > 0 && (
              <div className="case-rise mt-6 grid grid-cols-2 gap-6 border-t border-white/10 pt-5" style={{ animationDelay: "330ms" }}>
                {item.stats.slice(0, 4).map((s) => (
                  <div key={s.label}>
                    <p className="font-display text-4xl leading-none tracking-wide">{s.value}</p>
                    <p className="mt-1 text-xs text-neutral-500">{s.label}</p>
                  </div>
                ))}
              </div>
            )}

            {rows.length > 0 && (
              <dl className="case-rise mt-6 border-t border-white/10" style={{ animationDelay: "380ms" }}>
                {rows.map((r) => (
                  <div key={r.label} className="flex items-center justify-between gap-6 border-b border-white/10 py-3 text-sm">
                    <dt className="text-neutral-500">{r.label}</dt>
                    <dd className="text-right font-medium text-white">{r.value}</dd>
                  </div>
                ))}
              </dl>
            )}

            <div className="case-rise mt-7 flex items-center justify-between gap-4" style={{ animationDelay: "430ms" }}>
              {item.link ? (
                <a
                  href={item.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-semibold text-black transition hover:bg-[#E50914] hover:text-white"
                >
                  Full case study <ArrowUpRight className="size-4" />
                </a>
              ) : item.videoSrc ? (
                <button
                  type="button"
                  onClick={() => setPlayingIndex(index)}
                  className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-semibold text-black transition hover:bg-[#E50914] hover:text-white"
                >
                  <Play className="size-4" fill="currentColor" /> Play film
                </button>
              ) : (
                <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-neutral-500">Full film coming soon</span>
              )}

              {total > 1 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => go(-1)}
                    aria-label="Previous project"
                    className="grid size-11 place-items-center rounded-full border border-white/15 text-white transition hover:border-[#E50914] hover:text-[#E50914]"
                  >
                    <ChevronLeft className="size-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => go(1)}
                    aria-label="Next project"
                    className="grid size-11 place-items-center rounded-full border border-white/15 text-white transition hover:border-[#E50914] hover:text-[#E50914]"
                  >
                    <ChevronRight className="size-5" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}