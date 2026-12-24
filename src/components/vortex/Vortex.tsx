"use client";

// Work page Vortex: scroll to fly down a tunnel of curved WebGL cards; click one and it peels out into its case.
// Styling is Tailwind (theme colours/fonts from globals.css); the small state/keyframe block lives in
// globals.css under "Work pages: WebGL vortex".
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  Fragment,
} from "react";
import Link from "next/link";
import CustomCursor from "@/components/fx/CustomCursor";
import type { WorkCategory } from "@/data/work";
import Logo from "@/components/layout/Logo";
import { STUDIO, campaignsFor } from "./data";
import { filmFrame, paintCard, siteFonts } from "./cardCanvas";
import { VortexEngine } from "./engine";

const pad = (n: number) => String(n).padStart(2, "0");
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
type Vars = CSSProperties & Record<`--${string}`, string | number>;

/* shared Tailwind class strings */
const glassBtn =
  "h-[44px] rounded-full border border-[var(--line)] bg-[var(--glass)] px-5 text-[15px] leading-none font-bold backdrop-blur-[14px] backdrop-saturate-[1.4] transition-[background,transform] duration-200 ease-[var(--ease)] hover:bg-[var(--glass-h)] active:scale-95 aria-expanded:bg-[var(--glass-h)] max-[760px]:h-10 max-[760px]:px-4 max-[760px]:text-sm";
const roundBtn =
  "grid size-[46px] place-items-center rounded-full border border-[var(--line)] bg-[var(--glass)] p-0 transition-[background,transform] duration-200 ease-[var(--ease)] hover:bg-[var(--glass-h)] active:scale-[0.92]";
const icon = "size-4 fill-none stroke-current [stroke-linecap:round] [stroke-linejoin:round] [stroke-width:1.6]";
/** panel children rise in one after another when the case opens */
const rise = "group-data-[case=true]/vx:animate-[vx-rise_0.75s_var(--ease)_backwards] [animation-delay:calc(var(--i)*55ms+0.42s)]";

function useMedia(q: string) {
  return useSyncExternalStore(
    (cb) => {
      const m = matchMedia(q);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => matchMedia(q).matches,
    () => false,
  );
}



/**
 * A heading that always fits: starts at the size in `className` and shrinks until the longest
 * word fits the width and the text takes `lines` lines at most.
 */
function FitTitle({ text, lines, className, id }: { text: string; lines: number; className: string; id?: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let width = -1;
    const fit = () => {
      width = el.clientWidth;
      if (!width) return;
      el.style.fontSize = "";
      el.style.overflowWrap = "normal";
      el.style.whiteSpace = lines === 1 ? "nowrap" : "";
      const css = getComputedStyle(el);
      const max = parseFloat(css.fontSize);
      const lh = parseFloat(css.lineHeight) / max;
      const fits = (size: number) => {
        el.style.fontSize = `${size}px`;
        return el.scrollWidth <= width + 1 && el.offsetHeight <= size * lh * lines + 2;
      };
      if (fits(max)) return;
      let lo = 22;
      let hi = max;
      while (hi - lo > 0.5) {
        const mid = (lo + hi) / 2;
        if (fits(mid)) lo = mid;
        else hi = mid;
      }
      // Extremely long even at the smallest size: break inside the word instead of running off the screen
      if (!fits(lo)) {
        el.style.whiteSpace = "";
        el.style.overflowWrap = "anywhere";
      }
    };
    fit();
    const ro = new ResizeObserver(() => el.clientWidth !== width && fit());
    ro.observe(el);
    let dead = false;
    void document.fonts.ready.then(() => !dead && fit());
    return () => {
      dead = true;
      ro.disconnect();
    };
  }, [text, lines]);
  return (
    <h2 ref={ref} id={id} className={className}>
      {text}
    </h2>
  );
}

/** Counts a stat like "+38%" up from 0 when the case opens. */
function CountUp({ value, run, reduced }: { value: string; run: boolean; reduced: boolean }) {
  const m = value.match(/^([^\d]*)([\d.]+)(.*)$/);
  const animate = !!m && run && !reduced;
  const [frame, setFrame] = useState<string | null>(null);
  useEffect(() => {
    if (!animate || !m) return;
    const pre = m[1] ?? "";
    const num = m[2] ?? "0";
    const post = m[3] ?? "";
    const target = parseFloat(num);
    const dec = num.includes(".") ? (num.split(".")[1]?.length ?? 0) : 0;
    const start = performance.now() + 420;
    let raf = 0;
    const step = (now: number) => {
      const t = clamp((now - start) / 900, 0, 1);
      const e = 1 - Math.pow(1 - t, 3);
      setFrame(`${pre}${(target * e).toFixed(dec)}${post}`);
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      setFrame(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- m is derived from value
  }, [value, animate]);
  return <>{animate && frame !== null ? frame : value}</>;
}

/** How far the last fly-in got: if newer cards arrive late, the rebuilt scene carries on from there instead of jumping. */
let flyIn = { slug: "", at: -Infinity, done: 0 };

/** `ready` = the newest cards are here, the 3D scene can be built. */
export default function Vortex({ category, ready }: { category: WorkCategory; ready: boolean }) {
  const CARDS = useMemo(() => campaignsFor(category), [category]);
  const N = CARDS.length;
  const REAL = useMemo(() => CARDS.map((c, i) => (c.ghost ? -1 : i)).filter((i) => i >= 0), [CARDS]);

  const rootRef = useRef<HTMLElement>(null);
  const pinRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const slotRef = useRef<HTMLDivElement>(null);
  const cursorRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLSpanElement>(null);
  const engineRef = useRef<VortexEngine | null>(null);
  const canvases = useRef<HTMLCanvasElement[]>([]);
  const images = useRef<(HTMLImageElement | null)[]>([]);
  const glueRef = useRef<HTMLDivElement>(null);
  const drag = useRef({ id: -1, x: 0, y: 0, moved: false });
  const curRef = useRef(0);

  // This page always stays dark (no light-mode toggle)
  const theme = "dark";
  const dark = true;
  const reduced = useMedia("(prefers-reduced-motion: reduce)");
  const [cur, setCur] = useState(0);
  const [open, setOpen] = useState<number | null>(null);
  const [shownCase, setShownCase] = useState(0);
  const [hover, setHover] = useState(-1);
  const [indexOpen, setIndexOpen] = useState(false);
  const [playing, setPlaying] = useState<number | null>(null);
  /** width / height of the film that is playing */
  const [ratio, setRatio] = useState(16 / 9);
  /** The ring is on screen: the text comes in together with it */
  const [shown, setShown] = useState(false);
  const [flat, setFlat] = useState<string[] | null>(null);

  const measure = useCallback(() => {
    const r = rootRef.current?.getBoundingClientRect() ?? new DOMRect();
    const span = Math.max(1, r.height - (pinRef.current?.clientHeight ?? innerHeight));
    return { r, span, top: scrollY + r.top };
  }, []);
  const progress = useCallback(() => {
    const { r, span } = measure();
    return clamp(-r.top / span, 0, 1) * (N - 1);
  }, [measure, N]);
  const goTo = useCallback(
    (i: number, behavior: ScrollBehavior = "smooth") => {
      const { span, top } = measure();
      const jump = (k: number, how: ScrollBehavior) => window.scrollTo({ top: top + (clamp(k, 0, N - 1) / (N - 1)) * span, behavior: how });
      // Still in the opening roll: first bring the page to the card on screen, so the ring moves on from there
      const at = engineRef.current?.skipIntro() ?? null;
      if (at !== null) jump(at, "instant");
      jump(i, reduced ? "instant" : behavior);
    },
    [measure, reduced, N],
  );

  /** The visitor scrolls or touches during the opening roll: the page takes over from the card on screen. */
  const takeOver = useCallback(() => {
    const at = engineRef.current?.skipIntro() ?? null;
    if (at === null) return;
    const { span, top } = measure();
    window.scrollTo({ top: top + (clamp(at, 0, N - 1) / (N - 1)) * span, behavior: "instant" });
  }, [measure, N]);

  // build the engine once per category
  useEffect(() => {
    if (!ready) return;
    const host = stageRef.current!;
    canvases.current = CARDS.map((c) => paintCard(c, null));
    let eng: VortexEngine | null = null;
    try {
      eng = new VortexEngine(host, {
        canvases: canvases.current,
        colors: CARDS.map((c) => c.color),
        dark: rootRef.current?.getAttribute("data-theme") !== "light",
        reduced: matchMedia("(prefers-reduced-motion: reduce)").matches,
        intro: flyIn.slug === category.slug && performance.now() - flyIn.at < 1000 ? flyIn.done : 0,
        onFrame: (d) => {
          if (barRef.current) barRef.current.style.transform = `scaleX(${clamp(d / (N - 1), 0, 1)})`;
          const i = Math.round(clamp(d, 0, N - 1));
          if (i !== curRef.current) {
            curRef.current = i;
            setCur(i);
          }
        },
      });
      engineRef.current = eng;
      eng.setSlot(slotRef.current);
      eng.setOverlay(glueRef.current);
      eng.setTarget(progress());
    } catch {
      eng = null; // no WebGL: fall back to a flat strip of the painted cards
    }
    let dead = false;
    const f = siteFonts();
    const fonts = Promise.all([document.fonts.load(`500 64px ${f.display}`), document.fonts.load(`500 20px ${f.mono}`)]).catch(
      () => undefined,
    );
    const flatten = () => setFlat(canvases.current.map((x) => x.toDataURL("image/webp", 0.8)));
    // the cards on screen when the roll begins (it starts on the last one)
    const firstSeen = new Set([N - 1, N - 2, 0, 1]);
    const painted = CARDS.map((c, i) => {
      const im = c.img ? new Image() : null;
      if (im) {
        im.decoding = "async";
        im.fetchPriority = firstSeen.has(i) ? "high" : "low";
        im.src = c.img;
      }
      return Promise.all([im ? im.decode().catch(() => undefined) : undefined, fonts]).then(() => {
        if (dead) return;
        const cv = canvases.current[i];
        images.current[i] = im && im.naturalWidth ? im : null;
        if (cv) paintCard(c, images.current[i], cv);
        eng?.refresh(i);
        if (!eng) flatten();
      });
    });
    if (!eng) flatten();
    // Open as soon as the cards in front have their picture, after half a second at most. Later pictures drop in while it rolls.
    let wait = 0;
    void Promise.race([Promise.all(painted.filter((_, i) => firstSeen.has(i))), new Promise((done) => (wait = window.setTimeout(done, 500)))]).then(() => {
      if (dead) return;
      // Every category begins at the top of the page = the roll always ends on the first card
      if (eng && eng.intro === 0) window.scrollTo({ top: 0, behavior: "instant" });
      eng?.start();
      setShown(true);
    });
    return () => {
      dead = true;
      clearTimeout(wait);
      if (eng?.started) flyIn = { slug: category.slug, at: performance.now(), done: eng.intro };
      eng?.dispose();
      engineRef.current = null;
    };
  }, [CARDS, N, progress, ready, category.slug]);

  useEffect(() => engineRef.current?.setTheme(dark), [dark]);
  useEffect(() => engineRef.current?.setReduced(reduced), [reduced]);

  // Film on: the card drops its text and becomes a frame for the film. Film off: the text comes back.
  useEffect(() => {
    const c = playing === null ? undefined : CARDS[playing];
    const cv = playing === null ? undefined : canvases.current[playing];
    if (playing === null || !c || !cv) return;
    const im = images.current[playing] ?? null;
    paintCard(c, im, cv, ratio);
    engineRef.current?.refresh(playing);
    return () => {
      paintCard(c, im, cv);
      engineRef.current?.refresh(playing);
    };
  }, [playing, ratio, CARDS]);

  // scroll drives the camera; settle on the nearest card when scrolling stops
  useEffect(() => {
    let t = 0;
    const onScroll = () => {
      const p = progress();
      // moved with the scrollbar during the opening: follow it
      if (p > 0.02) engineRef.current?.skipIntro();
      engineRef.current?.setTarget(p);
      clearTimeout(t);
      t = window.setTimeout(() => {
        if (open !== null || indexOpen) return;
        const { r } = measure();
        const pinned = r.top <= 0 && r.bottom >= (pinRef.current?.clientHeight ?? innerHeight);
        const q = progress();
        if (pinned && Math.abs(q - Math.round(q)) > 0.01) goTo(Math.round(q));
      }, 170);
    };
    addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => {
      removeEventListener("scroll", onScroll);
      clearTimeout(t);
    };
  }, [progress, measure, goTo, open, indexOpen]);

  // Leftover scrolling from the page before (trackpad glide, one more wheel notch) must not push the ring
  useEffect(() => {
    const born = performance.now();
    let last = born;
    const block = (e: Event) => {
      const now = performance.now();
      const sameGlide = now - last < 200 && now - born < 3000; // no pause yet = still the old scroll
      last = now;
      if (now - born < 800 || sameGlide) e.preventDefault();
      else {
        takeOver();
        removeEventListener("wheel", block);
      }
    };
    addEventListener("wheel", block, { passive: false });
    return () => removeEventListener("wheel", block);
  }, [takeOver]);

  // lock page scroll while a case or the index is open
  useEffect(() => {
    if (open === null && !indexOpen) return;
    const block = (e: Event) => {
      const el = e.target as Element | null;
      if (!el?.closest?.("[data-vx-scroll]")) e.preventDefault();
    };
    addEventListener("wheel", block, { passive: false });
    addEventListener("touchmove", block, { passive: false });
    return () => {
      removeEventListener("wheel", block);
      removeEventListener("touchmove", block);
    };
  }, [open, indexOpen]);

  const openCase = useCallback(
    (i: number) => {
      if (CARDS[i]?.ghost) return;
      setOpen(i);
      setShownCase(i);
      setPlaying(null);
      setHover(-1);
      setIndexOpen(false);
      engineRef.current?.setHover(-1);
      engineRef.current?.open(i);
      goTo(i, "instant");
    },
    [goTo, CARDS],
  );
  const closeCase = useCallback(() => {
    setOpen(null);
    setPlaying(null);
    engineRef.current?.open(null);
    stageRef.current?.focus({ preventScroll: true });
  }, []);
  const step = (d: number) => {
    if (open !== null) {
      const k = REAL.indexOf(open);
      const next = REAL[(((k + d) % REAL.length) + REAL.length) % REAL.length];
      if (next !== undefined) openCase(next);
    } else goTo(clamp(cur + d, 0, N - 1));
  };

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (open !== null) closeCase();
      setIndexOpen(false);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [open, closeCase]);

  // "View" pill that trails the mouse
  useEffect(() => {
    let raf = 0;
    const s = { x: 0, y: 0, tx: 0, ty: 0 };
    const move = (e: globalThis.PointerEvent) => {
      s.tx = e.clientX;
      s.ty = e.clientY;
    };
    const loop = () => {
      s.x += (s.tx - s.x) * 0.22;
      s.y += (s.ty - s.y) * 0.22;
      if (cursorRef.current) cursorRef.current.style.transform = `translate3d(${s.x}px, ${s.y}px, 0)`;
      raf = requestAnimationFrame(loop);
    };
    addEventListener("pointermove", move, { passive: true });
    raf = requestAnimationFrame(loop);
    return () => {
      removeEventListener("pointermove", move);
      cancelAnimationFrame(raf);
    };
  }, []);

  const onPinMove = (e: PointerEvent<HTMLDivElement>) => {
    const r = pinRef.current!.getBoundingClientRect();
    engineRef.current?.setPointer(((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1));
  };
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    takeOver();
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
    if (e.pointerType === "mouse") e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (d.id === e.pointerId && e.buttons && e.pointerType === "mouse") {
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      if (!d.moved && Math.hypot(dx, dy) > 5) d.moved = true;
      if (d.moved) {
        window.scrollBy({ top: -(dy * 2.2 + dx * 1.4), behavior: "instant" });
        d.x = e.clientX;
        d.y = e.clientY;
      }
      return;
    }
    if (e.pointerType !== "mouse" || open !== null) return;
    const i = engineRef.current?.pick(e.clientX, e.clientY) ?? -1;
    if (i !== hover) {
      setHover(i);
      engineRef.current?.setHover(i);
    }
  };
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (d.id !== e.pointerId) return;
    drag.current.id = -1;
    if (d.moved) return;
    const i = engineRef.current?.pick(e.clientX, e.clientY) ?? -1;
    if (i >= 0) openCase(i);
  };
  const onLeave = () => {
    setHover(-1);
    engineRef.current?.setHover(-1);
    engineRef.current?.setPointer(0, 0);
  };
  const onStageKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const k = e.key;
    if (["ArrowDown", "ArrowRight", "PageDown"].includes(k)) step(1);
    else if (["ArrowUp", "ArrowLeft", "PageUp"].includes(k)) step(-1);
    else if (k === "Home") goTo(0);
    else if (k === "End") goTo(N - 1);
    else if (k === "Enter" || k === " ") openCase(cur);
    else return;
    e.preventDefault();
  };
  const onCaseKey = (e: KeyboardEvent<HTMLElement>) => {
    if (e.target instanceof HTMLVideoElement) return; // arrows seek / change volume in the film
    if (e.key === "ArrowRight" || e.key === "ArrowDown") step(1);
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") step(-1);
    else return;
    e.preventDefault();
  };
  const sc = CARDS[shownCase]!;
  const cc = CARDS[cur]!;
  const hc = CARDS[Math.max(0, hover)]!;
  const isCase = open !== null;
  /** All "coming soon" cards share one caption, so the same words don't blink while the ring rolls past them */
  const captionOf = (i: number) => (CARDS[i]?.ghost ? CARDS.findIndex((c) => c.ghost) : i);
  const togglePlay = () => {
    setRatio(16 / 9);
    setPlaying((p) => (p === shownCase ? null : shownCase));
  };
  const box = filmFrame(ratio);
  const pct = (v: number) => `${v * 100}%`;
  const film = !isCase || !sc.video ? null : playing === shownCase ? (
    <video
      key={sc.video + shownCase}
      src={sc.video}
      poster={sc.img || undefined}
      autoPlay
      controls
      playsInline
      onLoadedMetadata={(e) => {
        const { videoWidth: w, videoHeight: h } = e.currentTarget;
        if (w && h) setRatio(w / h);
      }}
      onEnded={(e) => {
        if (document.fullscreenElement === e.currentTarget) void document.exitFullscreen();
        setPlaying(null);
      }}
      style={flat ? undefined : { left: pct(box.x), top: pct(box.y), width: pct(box.w), height: pct(box.h) }}
      className={`absolute bg-black animate-[vx-fade_0.35s_var(--ease)_backwards] ${
        flat ? "inset-0 m-auto aspect-[1.6] max-h-full max-w-full rounded-[18px] object-contain" : "rounded-[2.15cqw] object-cover"
      }`}
    />
  ) : (
    <button
      key={`play-${shownCase}`}
      type="button"
      onClick={togglePlay}
      aria-label={`Play ${sc.brand}`}
      className="absolute inset-0 m-auto grid size-[72px] place-items-center rounded-full border border-white/25 bg-black/55 text-white backdrop-blur-[10px] transition-[background,transform] duration-200 ease-[var(--ease)] hover:scale-105 hover:bg-black/75 active:scale-95 animate-[vx-fade_0.5s_var(--ease)_0.7s_backwards] max-[760px]:size-[56px]"
    >
      <svg viewBox="0 0 16 16" aria-hidden="true" className="size-6 translate-x-[1px] fill-current">
        <path d="M5 3v10l8-5z" />
      </svg>
    </button>
  );

  return (
    <main
      ref={rootRef}
      data-theme={theme}
      data-case={isCase}
      data-index={indexOpen}
      onKeyDown={isCase ? onCaseKey : undefined}
      style={{ "--n": N } as Vars}
      className="vx group/vx relative h-[calc(100svh+(var(--n)-1)*46svh)] overflow-clip bg-[var(--bg)] font-sans text-[15px] leading-[1.4] text-[var(--fg)] antialiased"
    >
      <CustomCursor />
      <div ref={pinRef} onPointerMove={onPinMove} className="sticky top-0 h-svh min-h-[560px] overflow-clip">
        {/* WebGL stage */}
        <div
          ref={stageRef}
          tabIndex={0}
          role="group"
          aria-roledescription="carousel"
          aria-label={`${N} projects. Scroll or use the arrow keys to move through them, Enter to open the one in front.`}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerLeave={onLeave}
          onKeyDown={onStageKey}
          className="vx-stage absolute inset-0 touch-pan-y outline-none focus-visible:after:pointer-events-none focus-visible:after:absolute focus-visible:after:inset-2.5 focus-visible:after:rounded-[22px] focus-visible:after:shadow-[inset_0_0_0_2px_var(--fg)] focus-visible:after:content-['']"
        >
          {flat && (
            <ul className="m-0 flex h-full list-none items-center gap-4 overflow-x-auto px-[var(--gut)] pt-[120px] pb-[200px]">
              {CARDS.map((c, i) => (
                <li key={c.id}>
                  <button
                    type="button"
                    disabled={c.ghost}
                    onClick={() => openCase(i)}
                    aria-label={`Open ${c.brand}, ${c.title}`}
                    className="block border-0 bg-transparent p-0"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- data: URL painted on a canvas */}
                    <img src={flat[i]} alt="" className="block w-[min(60vw,420px)] rounded-2xl" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Header */}
        <header className="pointer-events-none absolute inset-x-0 top-0 z-[3] grid grid-cols-[1fr_auto] items-start px-[var(--gut)] py-[22px] max-[760px]:pt-[18px]">
          <Link
            href="/"
            aria-label={`${STUDIO}, home`}
            className="pointer-events-auto justify-self-start animate-[vx-in_0.9s_var(--ease)_backwards]"
          >
            <Logo />
          </Link>
          <nav
            aria-label="Studio"
            className="pointer-events-auto col-start-2 row-start-1 flex gap-1.5 max-[520px]:gap-1 transition-[opacity,transform] duration-300 ease-[var(--ease)] animate-[vx-in_0.9s_var(--ease)_0.16s_backwards] group-data-[case=true]/vx:pointer-events-none group-data-[case=true]/vx:-translate-y-2 group-data-[case=true]/vx:opacity-0"
          >
            <Link href={`/#work-${category.slug}`} scroll={false} className={`${glassBtn} inline-flex items-center gap-2 max-[520px]:w-10 max-[520px]:justify-center max-[520px]:!px-0`}>
              <span aria-hidden="true">←</span>
              <span className="max-[520px]:sr-only">Back to site</span>
            </Link>
            <button
              type="button"
              aria-expanded={indexOpen}
              disabled={REAL.length === 0}
              onClick={() => {
                setIndexOpen((v) => !v);
                        }}
              className={`${glassBtn} disabled:opacity-40`}
            >
              Index <span className="ml-1 font-medium tabular-nums text-[var(--mute)]">{REAL.length}</span>
            </button>
          </nav>
        </header>

        {/* Keeps the text readable when a card passes behind it */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-0 z-[1] h-[62%] w-[min(900px,72vw)] bg-[radial-gradient(farthest-side_at_0%_100%,color-mix(in_srgb,var(--bg)_92%,transparent)_25%,transparent)] transition-opacity duration-500 ease-[var(--ease)] group-data-[case=true]/vx:opacity-0 max-[760px]:h-[44%] max-[760px]:w-full max-[760px]:bg-[linear-gradient(to_top,var(--bg)_45%,transparent)]"
        />

        {/* The project in front: tags, name, artist, short line (same style as the opened card) */}
        <div className="pointer-events-none absolute bottom-[clamp(28px,5.5vh,56px)] left-[var(--gut)] z-[2] w-[min(560px,46vw)] transition-[opacity,transform] duration-[400ms] ease-[var(--ease)] group-data-[case=true]/vx:translate-y-2 group-data-[case=true]/vx:opacity-0 group-data-[index=true]/vx:translate-y-2 group-data-[index=true]/vx:opacity-0 max-[760px]:bottom-[46px] max-[760px]:w-[calc(100%-var(--gut)*2)]">
          <p aria-live="polite" className="sr-only">
            Project {cur + 1} of {N}: {cc.brand}
            {cc.artist && ` by ${cc.artist}`}
          </p>
          <div aria-hidden="true" className={`relative ${shown ? "animate-[vx-in_0.8s_var(--ease)_backwards]" : "opacity-0"}`}>
            {CARDS.map((c, i) => i === captionOf(i) && (
              <div
                key={c.id}
                className={`absolute bottom-0 left-0 w-full transition-[opacity,transform] duration-[600ms] ease-[var(--ease)] ${
                  i === captionOf(cur) ? "translate-y-0 opacity-100 delay-[60ms]" : i < cur ? "-translate-y-6 opacity-0" : "translate-y-6 opacity-0"
                }`}
              >
                <p className="m-0 flex flex-wrap gap-2 text-[13px] leading-none font-bold">
                  <span className="rounded-full px-3.5 py-2 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.12)]" style={{ background: c.color, color: c.ink }}>
                    {category.title}
                  </span>
                  {c.year && <span className="rounded-full px-3.5 py-2 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.28)]">{c.year}</span>}
                </p>
                <FitTitle
                  text={c.brand}
                  lines={2}
                  className="mt-5 mb-0 font-display text-[length:var(--brand)] leading-[0.92] uppercase max-[760px]:mt-4"
                />
                {c.artist && (
                  <p className="mt-2.5 text-[clamp(16px,1.35vw,20px)] leading-[1.15] font-medium uppercase [overflow-wrap:anywhere]">
                    <span className="serif-em mr-[0.3em]">by</span>
                    {c.artist}
                  </p>
                )}
                {(c.ghost || c.headline) && (
                  <p className="mt-3 line-clamp-2 text-[17px] leading-[1.35] text-[var(--soft)] max-[760px]:mt-2 max-[760px]:text-base">
                    {c.ghost ? c.title : c.headline}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Ticks + progress bar */}
        <div className={`absolute right-[var(--gut)] bottom-[clamp(22px,4.5vh,44px)] z-[2] flex flex-col items-end gap-2.5 transition-[opacity,transform] duration-[400ms] ease-[var(--ease)] ${shown ? "animate-[vx-in_0.8s_var(--ease)_backwards]" : "invisible"} group-data-[case=true]/vx:pointer-events-none group-data-[case=true]/vx:translate-y-2 group-data-[case=true]/vx:opacity-0 max-[760px]:right-[var(--gut)] max-[760px]:bottom-[22px] max-[760px]:left-[var(--gut)] max-[760px]:items-stretch`}>
          <p aria-hidden="true" className="m-0 flex text-xl leading-[1.3] font-medium tabular-nums max-[760px]:hidden">
            <span className="inline-block h-[1.3em] overflow-hidden">
              <span className="flex flex-col transition-transform duration-[550ms] ease-[var(--ease)]" style={{ transform: `translateY(${-cur * 1.3}em)` }}>
                {CARDS.map((c, i) => (
                  <span key={c.id} className="h-[1.3em]">
                    {pad(i + 1)}
                  </span>
                ))}
              </span>
            </span>
            <span className="ml-[0.35em] text-[var(--mute)]">/ {pad(N)}</span>
          </p>
          <ol className="m-0 flex list-none p-0 max-[760px]:hidden">
            {CARDS.map((c, i) => (
              <li key={c.id}>
                <button
                  type="button"
                  style={{ "--c": c.ghost ? "var(--mute)" : c.color } as Vars}
                  aria-label={`${c.brand}, ${c.title}`}
                  aria-current={i === cur ? "true" : undefined}
                  onClick={() => goTo(i)}
                  className="group/tick relative block h-[30px] w-3.5 border-0 bg-transparent p-0 before:absolute before:bottom-0 before:left-1.5 before:h-3 before:w-0.5 before:origin-bottom before:rounded-sm before:bg-[var(--fg)] before:opacity-25 before:transition-[transform,opacity,background] before:duration-300 before:ease-[var(--spring)] before:content-[''] hover:before:scale-y-[1.45] hover:before:opacity-60 aria-[current=true]:before:scale-y-[2.2] aria-[current=true]:before:bg-[var(--c)] aria-[current=true]:before:opacity-100 focus-visible:rounded focus-visible:outline-offset-0"
                >
                  <span className="pointer-events-none absolute bottom-[calc(100%+6px)] left-[7px] -translate-x-1/2 translate-y-1 scale-[0.92] whitespace-nowrap rounded-lg bg-[var(--fg)] px-2.5 py-1.5 text-[13px] leading-none font-bold text-[var(--bg)] opacity-0 transition-[opacity,transform] duration-200 ease-[var(--ease)] group-hover/tick:translate-y-0 group-hover/tick:scale-100 group-hover/tick:opacity-100 group-focus-visible/tick:translate-y-0 group-focus-visible/tick:scale-100 group-focus-visible/tick:opacity-100">
                    {c.brand}
                  </span>
                </button>
              </li>
            ))}
          </ol>
          <span aria-hidden="true" className="block h-px w-[calc(var(--n)*14px)] bg-[var(--line)] max-[760px]:w-full">
            <span ref={barRef} className="block h-full origin-left scale-x-0 bg-[var(--fg)]" />
          </span>
        </div>

        {/* Pill that trails the mouse over a card */}
        <div aria-hidden="true" className="pointer-events-none fixed top-0 left-0 z-[6] [@media(hover:none)]:hidden">
          <div ref={cursorRef} className="absolute top-0 left-0">
            <span
              className={`inline-flex origin-top-left items-center gap-2 whitespace-nowrap rounded-full bg-[var(--fg)] py-2 pr-[13px] pl-2.5 text-sm leading-none font-bold text-[var(--bg)] shadow-[var(--shadow)] transition-[opacity,transform] ease-[var(--spring)] [transition-duration:160ms,240ms] ${
                hover >= 0 && !isCase ? "translate-x-[18px] translate-y-[18px] scale-100 opacity-100" : "translate-x-[18px] translate-y-[18px] scale-[0.6] opacity-0"
              }`}
            >
              <i className="size-2 rounded-full shadow-[0_0_0_1.5px_color-mix(in_srgb,var(--bg)_40%,transparent)]" style={{ background: hc.color }} />
              {hc.brand}
              <b className="font-medium opacity-60">{hc.ghost ? "Soon" : "View"}</b>
            </span>
          </div>
        </div>

        {/* Case view: the card flies into .vx-slot, details rise in on the right */}
        <section
          role="dialog"
          aria-modal="true"
          aria-labelledby="vx-case-title"
          aria-hidden={!isCase}
          inert={!isCase}
          onClick={(e) => {
            if (e.target === e.currentTarget) closeCase();
          }}
          className="pointer-events-none absolute inset-0 z-[4] group-data-[case=true]/vx:pointer-events-auto"
        >
          <div
            ref={slotRef}
            className="vx-slot pointer-events-none absolute top-[116px] right-[calc(min(420px,34vw)+var(--gut)+clamp(24px,4vw,72px))] bottom-20 left-[clamp(16px,4vw,72px)] grid place-items-center group-data-[case=true]/vx:pointer-events-auto max-[760px]:top-[72px] max-[760px]:right-[var(--gut)] max-[760px]:bottom-auto max-[760px]:left-[var(--gut)] max-[760px]:h-[calc((100vw-var(--gut)*2)/1.6)]"
          >
            {flat && (
              // eslint-disable-next-line @next/next/no-img-element -- data: URL painted on a canvas
              <img src={flat[shownCase]} alt="" className="size-full object-contain opacity-0 transition-opacity duration-300 group-data-[case=true]/vx:opacity-100" />
            )}
            {flat && film}
          </div>

          {/* Glued to the 3D card by the engine: the play button and the film tilt with it */}
          {!flat && (
            <div
              ref={glueRef}
              className="pointer-events-none absolute top-0 left-0 origin-top-left [container-type:size] group-data-[case=true]/vx:pointer-events-auto"
            >
              {film}
            </div>
          )}

          {/* Darkens the tunnel behind the text so it stays easy to read */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 w-[calc(min(420px,34vw)+var(--gut)+clamp(12px,2vw,36px))] bg-[linear-gradient(to_left,var(--bg)_85%,transparent)] opacity-0 transition-opacity duration-500 ease-[var(--ease)] group-data-[case=true]/vx:opacity-90 max-[760px]:inset-x-0 max-[760px]:top-[calc(72px+(100vw-var(--gut)*2)/1.6+10px)] max-[760px]:w-auto max-[760px]:bg-[linear-gradient(to_top,var(--bg)_96%,transparent)]"
          />

          <article
            key={shownCase}
            data-vx-scroll
            style={{ "--c": sc.color } as Vars}
            className="absolute top-[88px] right-[var(--gut)] bottom-14 flex w-[min(420px,34vw)] flex-col overflow-y-auto overscroll-contain opacity-0 transition-opacity duration-200 ease-[var(--ease)] [scrollbar-width:none] group-data-[case=true]/vx:opacity-100 max-[760px]:top-[calc(72px+(100vw-var(--gut)*2)/1.6+12px)] max-[760px]:bottom-0 max-[760px]:left-[var(--gut)] max-[760px]:w-auto max-[760px]:pt-3 max-[760px]:pb-8"
          >
            <div className="my-auto w-full max-[760px]:my-0">
            <ul style={{ "--i": 0 } as Vars} aria-label="Category and year" className={`m-0 flex list-none flex-wrap gap-2 p-0 text-[13px] leading-none font-bold ${rise}`}>
              <li className="rounded-full px-3.5 py-2" style={{ background: sc.color, color: sc.ink }}>
                {category.title}
              </li>
              {sc.year && <li className="rounded-full px-3.5 py-2 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.28)]">{sc.year}</li>}
            </ul>
            <div style={{ "--i": 1 } as Vars} className={`mt-6 max-[760px]:mt-4 ${rise}`}>
              <FitTitle
                id="vx-case-title"
                text={sc.brand}
                lines={3}
                className="m-0 font-display text-[clamp(52px,5.6vw,92px)] leading-[0.9] uppercase max-[760px]:text-[56px]"
              />
              {sc.artist && (
                <p className="mt-3 text-[clamp(17px,1.45vw,22px)] leading-[1.15] font-medium uppercase [overflow-wrap:anywhere]">
                  <span className="serif-em mr-[0.3em]">by</span>
                  {sc.artist}
                </p>
              )}
            </div>
            {(sc.headline || sc.text) && (
              <div style={{ "--i": 2 } as Vars} className={`mt-6 max-[760px]:mt-4 ${rise}`}>
                {sc.headline && <p className="m-0 text-[19px] leading-[1.3] font-medium">{sc.headline}</p>}
                {sc.text && <p className="mt-2 max-w-[42ch] text-base leading-[1.5] text-[var(--soft)]">{sc.text}</p>}
              </div>
            )}
            {sc.stats.length > 0 && (
              <ul
                style={{ "--i": 4 } as Vars}
                className={`mt-[26px] grid list-none grid-cols-2 gap-4 border-t border-[var(--line)] p-0 pt-5 max-[760px]:mt-[18px] max-[760px]:pt-4 ${rise}`}
              >
                {sc.stats.map(([v, label]) => (
                  <li key={label}>
                    <strong className="block font-display text-[44px] leading-none font-normal tabular-nums max-[760px]:text-[36px]">
                      <CountUp value={v} run={isCase} reduced={reduced} />
                    </strong>
                    <span className="mt-1.5 block text-[13px] text-[var(--mute)]">{label}</span>
                  </li>
                ))}
              </ul>
            )}
            {/* Credits, set like the end titles of a film: what on the left, who / where on the right */}
            <dl
              style={{ "--i": 5 } as Vars}
              className={`mt-7 grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-7 gap-y-3.5 border-t border-[var(--line)] pt-6 max-[760px]:mt-5 max-[760px]:pt-5 ${rise}`}
            >
              {[
                ["Role", sc.role],
                ["Released on", sc.released],
              ]
                .filter(([, dd]) => dd)
                .map(([dt, dd]) => (
                  <Fragment key={dt}>
                    <dt className="text-[15px] text-[var(--mute)]">{dt}</dt>
                    <dd className="m-0 text-[17px] leading-[1.35] font-medium">
                      {(dd ?? "")
                        .split(/\s*[,·]\s*/)
                        .filter(Boolean)
                        .map((part) => (
                          <span key={part} className="block">
                            {part}
                          </span>
                        ))}
                    </dd>
                  </Fragment>
                ))}
            </dl>
            <div style={{ "--i": 6 } as Vars} className={`mt-8 max-[760px]:mt-6 flex items-center justify-between gap-3 ${rise}`}>
              {sc.link && !sc.video ? (
                <a
                  href={sc.link}
                  target="_blank"
                  rel="noreferrer"
                  className="group/cta inline-flex h-[52px] items-center gap-2.5 rounded-full bg-[var(--fg)] pr-6 pl-7 text-base font-bold text-[var(--bg)] transition-[transform,background] duration-200 hover:bg-white active:scale-[0.96]"
                >
                  Watch film
                  <svg viewBox="0 0 16 16" aria-hidden="true" className={`${icon} transition-transform duration-300 ease-[var(--spring)] group-hover/cta:translate-x-0.5 group-hover/cta:-translate-y-0.5`}>
                    <path d="M5 11 11 5M6 5h5v5" />
                  </svg>
                </a>
              ) : sc.video ? (
                <button
                  type="button"
                  onClick={togglePlay}
                  className="inline-flex h-[52px] items-center gap-2.5 rounded-full border-0 bg-[var(--fg)] pr-6 pl-7 text-base font-bold text-[var(--bg)] transition-[transform,background] duration-200 hover:bg-white active:scale-[0.96]"
                >
                  {playing === shownCase ? "Stop film" : "Play film"}
                  <svg viewBox="0 0 16 16" aria-hidden="true" className={icon}>
                    {playing === shownCase ? <rect x="4" y="4" width="8" height="8" rx="1" className="fill-current" /> : <path d="M5 3.5v9l7.5-4.5z" className="fill-current" />}
                  </svg>
                </button>
              ) : (
                <span className="text-base font-medium text-[var(--mute)]">Film coming soon</span>
              )}
              <div className="flex gap-1.5">
                {sc.link && sc.video && (
                  <a href={sc.link} target="_blank" rel="noreferrer" aria-label="Watch the full film (new tab)" title="Watch the full film" className={roundBtn}>
                    <svg viewBox="0 0 16 16" aria-hidden="true" className={icon}>
                      <path d="M5 11 11 5M6 5h5v5" />
                    </svg>
                  </a>
                )}
                <button type="button" aria-label="Previous project" onClick={() => step(-1)} className={roundBtn}>
                  <svg viewBox="0 0 16 16" aria-hidden="true" className={icon}>
                    <path d="M10 3.5 5.5 8l4.5 4.5" />
                  </svg>
                </button>
                <button type="button" aria-label="Next project" onClick={() => step(1)} className={roundBtn}>
                  <svg viewBox="0 0 16 16" aria-hidden="true" className={icon}>
                    <path d="M6 3.5 10.5 8 6 12.5" />
                  </svg>
                </button>
              </div>
            </div>
            </div>
          </article>

          <button
            type="button"
            aria-label="Close case"
            onClick={closeCase}
            className={`${roundBtn} absolute top-[18px] right-[var(--gut)] !size-[42px] -rotate-45 scale-[0.8] opacity-0 backdrop-blur-[14px] [transition:opacity_0.2s_var(--ease),transform_0.35s_var(--spring),background_0.18s] group-data-[case=true]/vx:rotate-0 group-data-[case=true]/vx:scale-100 group-data-[case=true]/vx:opacity-100 group-data-[case=true]/vx:[transition-delay:0.3s,0.3s,0s] max-[760px]:top-4`}
          >
            <svg viewBox="0 0 16 16" aria-hidden="true" className={icon}>
              <path d="M4 4l8 8M12 4l-8 8" />
            </svg>
          </button>
        </section>

        {/* Index of all projects */}
        <div
          role="dialog"
          aria-label="All projects"
          inert={!indexOpen}
          className="pointer-events-none absolute top-24 bottom-[clamp(22px,4.5vh,44px)] left-[var(--gut)] z-[3] flex w-[min(480px,calc(100%-var(--gut)*2))] flex-col justify-end max-[760px]:top-20"
        >
          <ol
            data-vx-scroll
            className="m-0 max-h-full origin-bottom-left translate-y-2.5 scale-[0.97] list-none overflow-y-auto overscroll-contain rounded-[22px] border border-[var(--line)] bg-[color-mix(in_srgb,var(--bg)_78%,transparent)] px-[22px] py-2.5 opacity-0 shadow-[var(--shadow)] backdrop-blur-[24px] backdrop-saturate-[1.4] transition-[opacity,transform] duration-[350ms] ease-[var(--ease)] group-data-[index=true]/vx:pointer-events-auto group-data-[index=true]/vx:translate-y-0 group-data-[index=true]/vx:scale-100 group-data-[index=true]/vx:opacity-100 max-[760px]:px-4 max-[760px]:py-1.5"
          >
            {REAL.map((i, k) => {
              const c = CARDS[i]!;
              return (
                <li
                  key={c.id}
                  style={{ "--i": k } as Vars}
                  className="translate-y-2 opacity-0 transition-[opacity,transform] duration-[350ms] ease-[var(--ease)] [&+&]:border-t [&+&]:border-[var(--line)] group-data-[index=true]/vx:translate-y-0 group-data-[index=true]/vx:opacity-100 group-data-[index=true]/vx:[transition-delay:calc(var(--i)*18ms+60ms)]"
                >
                  <button
                    type="button"
                    onClick={() => openCase(i)}
                    onPointerEnter={() => goTo(i)}
                    onFocus={() => goTo(i)}
                    className={`group/row grid w-full grid-cols-[24px_9px_minmax(0,auto)_minmax(0,1fr)_auto] items-center gap-3 border-0 bg-transparent py-[11px] text-left text-base transition-colors hover:text-[var(--fg)] focus-visible:rounded-lg focus-visible:outline-offset-[-2px] max-[760px]:grid-cols-[22px_9px_minmax(0,1fr)_auto] max-[760px]:text-[15px] ${
                      i === cur ? "text-[var(--fg)]" : "text-[var(--mute)]"
                    }`}
                  >
                    <span className="text-sm font-medium tabular-nums text-[var(--mute)]">{pad(k + 1)}</span>
                    <i
                      className={`size-[9px] rounded-full shadow-[0_0_0_1px_var(--line)] transition-transform duration-300 ease-[var(--spring)] group-hover/row:scale-[1.35] ${i === cur ? "scale-[1.35]" : ""}`}
                      style={{ background: c.color }}
                    />
                    <span className="font-display text-[20px] leading-none uppercase [overflow-wrap:anywhere] transition-transform duration-300 ease-[var(--ease)] group-hover/row:translate-x-1">
                      {c.brand}
                    </span>
                    <span className="truncate text-sm opacity-80 max-[760px]:hidden">{c.title}</span>
                    <span className="text-sm font-medium tabular-nums">{c.year}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </main>
  );
}