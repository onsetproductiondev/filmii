"use client";

// Work page Vortex: scroll to fly down a tunnel of curved WebGL cards; click one and it peels out into its case.
// Styling is Tailwind (theme colours/fonts from globals.css); the small state/keyframe block lives in
// globals.css under "Work pages: WebGL vortex".
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import Link from "next/link";
import CustomCursor from "@/components/fx/CustomCursor";
import type { WorkCategory } from "@/data/work";
import { ABOUT, EMAIL, LINKS, STUDIO, TAGLINE, campaignsFor } from "./data";
import { paintCard, siteFonts } from "./cardCanvas";
import { VortexEngine } from "./engine";

const pad = (n: number) => String(n).padStart(2, "0");
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const THEME_KEY = "vx-theme";
type Vars = CSSProperties & Record<`--${string}`, string | number>;

/* shared Tailwind class strings */
const glassBtn =
  "h-[38px] rounded-full border border-[var(--line)] bg-[var(--glass)] px-4 font-mono text-[11px] uppercase tracking-[0.18em] backdrop-blur-[14px] backdrop-saturate-[1.4] transition-[background,transform] duration-200 ease-[var(--ease)] hover:bg-[var(--glass-h)] active:scale-95 aria-expanded:bg-[var(--glass-h)] max-[760px]:h-9 max-[760px]:px-3 max-[760px]:text-[10px] max-[520px]:px-2.5 max-[520px]:tracking-[0.12em]";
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

/** The site is dark; light mode is an opt-in toggle that is remembered. */
const themeSubs = new Set<() => void>();
function readTheme(): "dark" | "light" {
  try {
    return localStorage.getItem(THEME_KEY) === "light" ? "light" : "dark";
  } catch {
    return "dark"; // storage blocked
  }
}
function useTheme(): ["dark" | "light", () => void] {
  const theme = useSyncExternalStore(
    (cb) => {
      themeSubs.add(cb);
      return () => themeSubs.delete(cb);
    },
    readTheme,
    () => "dark" as const,
  );
  return [
    theme,
    () => {
      try {
        localStorage.setItem(THEME_KEY, theme === "dark" ? "light" : "dark");
      } catch {
        /* storage blocked */
      }
      themeSubs.forEach((f) => f());
    },
  ];
}

async function copyText(t: string) {
  try {
    await navigator.clipboard.writeText(t);
    return true;
  } catch {
    const ta = Object.assign(document.createElement("textarea"), { value: t });
    ta.style.cssText = "position:fixed;opacity:0";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }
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

export default function Vortex({ category }: { category: WorkCategory }) {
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
  const drag = useRef({ id: -1, x: 0, y: 0, moved: false });
  const curRef = useRef(0);
  const copyTimer = useRef(0);

  const [theme, toggleTheme] = useTheme();
  const dark = theme === "dark";
  const reduced = useMedia("(prefers-reduced-motion: reduce)");
  const [cur, setCur] = useState(0);
  const [open, setOpen] = useState<number | null>(null);
  const [shownCase, setShownCase] = useState(0);
  const [hover, setHover] = useState(-1);
  const [indexOpen, setIndexOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [playing, setPlaying] = useState<number | null>(null);
  const [flat, setFlat] = useState<string[] | null>(null);

  const measure = useCallback(() => {
    const r = rootRef.current!.getBoundingClientRect();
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
      window.scrollTo({ top: top + (clamp(i, 0, N - 1) / (N - 1)) * span, behavior: reduced ? "instant" : behavior });
    },
    [measure, reduced, N],
  );

  // build the engine once per category
  useEffect(() => {
    const host = stageRef.current!;
    canvases.current = CARDS.map((c) => paintCard(c, null));
    let eng: VortexEngine | null = null;
    try {
      eng = new VortexEngine(host, {
        canvases: canvases.current,
        colors: CARDS.map((c) => c.color),
        dark: rootRef.current?.getAttribute("data-theme") !== "light",
        reduced: matchMedia("(prefers-reduced-motion: reduce)").matches,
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
      eng.setTarget(progress());
    } catch {
      eng = null; // no WebGL: fall back to a flat strip of the painted cards
    }
    let dead = false;
    const f = siteFonts();
    const fonts = Promise.all([document.fonts.load(`64px ${f.display}`), document.fonts.load(`500 20px ${f.mono}`)]).catch(
      () => undefined,
    );
    const flatten = () => setFlat(canvases.current.map((x) => x.toDataURL("image/webp", 0.8)));
    CARDS.forEach((c, i) => {
      const im = c.img ? new Image() : null;
      if (im) {
        im.decoding = "async";
        im.src = c.img;
      }
      void Promise.all([im ? im.decode().catch(() => undefined) : undefined, fonts]).then(() => {
        if (dead) return;
        const cv = canvases.current[i];
        if (cv) paintCard(c, im && im.naturalWidth ? im : null, cv);
        eng?.refresh(i);
        if (!eng) flatten();
      });
    });
    if (!eng) flatten();
    return () => {
      dead = true;
      eng?.dispose();
      engineRef.current = null;
    };
  }, [CARDS, N, progress]);

  useEffect(() => engineRef.current?.setTheme(dark), [dark]);
  useEffect(() => engineRef.current?.setReduced(reduced), [reduced]);

  // scroll drives the camera; settle on the nearest card when scrolling stops
  useEffect(() => {
    let t = 0;
    const onScroll = () => {
      const p = progress();
      engineRef.current?.setTarget(p);
      if (p > 0.05) setScrolled(true);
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
      setContactOpen(false);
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
      setContactOpen(false);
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
    if (e.key === "ArrowRight" || e.key === "ArrowDown") step(1);
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") step(-1);
    else return;
    e.preventDefault();
  };
  const onCopy = async () => {
    if (await copyText(EMAIL)) {
      setCopied(true);
      clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(false), 1800);
    }
  };

  const sc = CARDS[shownCase]!;
  const cc = CARDS[cur]!;
  const hc = CARDS[Math.max(0, hover)]!;
  const isCase = open !== null;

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
            className="pointer-events-auto justify-self-start font-display text-[30px] leading-none tracking-[0.02em] animate-[vx-in_0.9s_var(--ease)_backwards] max-[760px]:text-[24px]"
          >
            <span className="max-[520px]:hidden">{STUDIO.toUpperCase()}</span>
            <span className="min-[521px]:hidden">{STUDIO.split(" ")[0]!.toUpperCase()}</span>
            <sup className="ml-0.5 align-[1.25em] font-sans text-[0.36em] font-semibold">®</sup>
          </Link>
          <p className="col-span-2 col-start-1 mt-1.5 whitespace-nowrap font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--mute)] animate-[vx-in_0.9s_var(--ease)_0.08s_backwards] max-[760px]:text-[10px]">
            {TAGLINE}
          </p>
          <nav
            aria-label="Studio"
            className="pointer-events-auto col-start-2 row-start-1 flex gap-1.5 max-[520px]:gap-1 transition-[opacity,transform] duration-300 ease-[var(--ease)] animate-[vx-in_0.9s_var(--ease)_0.16s_backwards] group-data-[case=true]/vx:pointer-events-none group-data-[case=true]/vx:-translate-y-2 group-data-[case=true]/vx:opacity-0"
          >
            <Link href="/#work" className={`${glassBtn} inline-flex items-center gap-1.5 max-[520px]:w-9 max-[520px]:justify-center max-[520px]:!px-0`}>
              <span aria-hidden="true">←</span>
              <span className="max-[520px]:sr-only">Back to Site</span>
            </Link>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
              aria-pressed={dark}
              className={`${glassBtn} vx-theme grid w-[38px] flex-none place-items-center !px-0 max-[760px]:w-9`}
            >
              <svg viewBox="0 0 20 20" aria-hidden="true" className="size-[18px] overflow-visible fill-none stroke-current [stroke-linecap:round] [stroke-linejoin:round] [stroke-width:1.6]">
                <g className="vx-sun">
                  <circle cx="10" cy="10" r="3.6" />
                  <path d="M10 2.2v2M10 15.8v2M2.2 10h2M15.8 10h2M4.5 4.5l1.4 1.4M14.1 14.1l1.4 1.4M4.5 15.5l1.4-1.4M14.1 5.9l1.4-1.4" />
                </g>
                <path className="vx-moon" d="M15.6 12.4A6.2 6.2 0 0 1 7.6 4.4a6.2 6.2 0 1 0 8 8Z" />
              </svg>
            </button>
            <button
              type="button"
              aria-expanded={indexOpen}
              disabled={REAL.length === 0}
              onClick={() => {
                setIndexOpen((v) => !v);
                setContactOpen(false);
              }}
              className={`${glassBtn} disabled:opacity-40`}
            >
              Index <sup className="ml-px text-[9px] tabular-nums text-[var(--mute)]">{REAL.length}</sup>
            </button>
            <div className="relative">
              <button
                type="button"
                aria-expanded={contactOpen}
                aria-controls="vx-contact"
                onClick={() => {
                  setContactOpen((v) => !v);
                  setIndexOpen(false);
                }}
                className={glassBtn}
              >
                Contact
              </button>
              <div
                id="vx-contact"
                role="dialog"
                aria-label="Contact"
                inert={!contactOpen}
                data-open={contactOpen}
                className="group/pop pointer-events-none absolute right-0 top-[calc(100%+8px)] w-[min(320px,calc(100vw-32px))] origin-[calc(100%-40px)_0] -translate-y-1 scale-[0.94] rounded-[20px] border border-[var(--line)] bg-[var(--glass-h)] p-[18px] opacity-0 shadow-[var(--shadow)] backdrop-blur-[22px] backdrop-saturate-150 transition-[opacity,transform] duration-200 ease-[var(--ease)] data-[open=true]:pointer-events-auto data-[open=true]:translate-y-0 data-[open=true]:scale-100 data-[open=true]:opacity-100"
              >
                <p className="mb-3.5 text-sm leading-normal text-[var(--soft)] opacity-0 translate-y-1.5 transition-[opacity,transform] duration-300 ease-[var(--ease)] group-data-[open=true]/pop:translate-y-0 group-data-[open=true]/pop:opacity-100">
                  {ABOUT}
                </p>
                <button
                  type="button"
                  data-done={copied}
                  onClick={() => void onCopy()}
                  className="vx-copy flex h-11 w-full items-center justify-between gap-2.5 rounded-full border border-[var(--line)] bg-transparent pr-3 pl-4 text-sm font-medium opacity-0 translate-y-1.5 transition-[opacity,transform,background] delay-[40ms] duration-300 ease-[var(--ease)] hover:bg-[var(--glass)] active:scale-[0.97] group-data-[open=true]/pop:translate-y-0 group-data-[open=true]/pop:opacity-100"
                >
                  <span>{EMAIL}</span>
                  <svg viewBox="0 0 20 20" aria-hidden="true" className="size-5 fill-none stroke-current [stroke-linecap:round] [stroke-linejoin:round] [stroke-width:1.5]">
                    <rect className="vx-copy-a" x="6.5" y="6.5" width="9" height="9" rx="2" />
                    <path className="vx-copy-a" d="M4 12.5V5.5A1.5 1.5 0 0 1 5.5 4h7" />
                    <path className="vx-copy-b" d="M4.5 10.5 8 14l7.5-8" />
                  </svg>
                </button>
                <span className="sr-only" aria-live="polite">
                  {copied ? "Email copied" : ""}
                </span>
                <ul className="mt-3.5 flex list-none gap-4 p-0 font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--mute)] opacity-0 translate-y-1.5 transition-[opacity,transform] delay-[80ms] duration-300 ease-[var(--ease)] group-data-[open=true]/pop:translate-y-0 group-data-[open=true]/pop:opacity-100">
                  {LINKS.map(([label, href]) => (
                    <li key={label}>
                      <a href={href} className="transition-colors hover:text-[var(--fg)]">
                        {label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </nav>
        </header>

        {/* Caption: rolling counter + big name */}
        <div
          aria-live="polite"
          className="pointer-events-none absolute bottom-[clamp(22px,4.5vh,44px)] left-[var(--gut)] z-[2] w-[min(680px,62vw)] transition-[opacity,transform] duration-[400ms] ease-[var(--ease)] group-data-[case=true]/vx:translate-y-2 group-data-[case=true]/vx:opacity-0 group-data-[index=true]/vx:translate-y-2 group-data-[index=true]/vx:opacity-0 max-[760px]:bottom-[46px] max-[760px]:w-[calc(100%-var(--gut)*2)]"
        >
          <p className="mb-2 flex gap-1.5 font-mono text-[11px] uppercase tracking-[0.16em] tabular-nums text-[var(--mute)] animate-[vx-in_1s_var(--ease)_0.35s_backwards]">
            <span className="text-[var(--accent)]">{category.title}</span>
            <span aria-hidden="true">·</span>
            <span aria-hidden="true" className="inline-block h-[1.3em] overflow-hidden leading-[1.3em] text-[var(--fg)]">
              <span
                className="flex flex-col transition-transform duration-[550ms] ease-[var(--ease)]"
                style={{ transform: `translateY(${-cur * 1.3}em)` }}
              >
                {CARDS.map((c, i) => (
                  <span key={c.id} className="h-[1.3em]">
                    {pad(i + 1)}
                  </span>
                ))}
              </span>
            </span>
            <span aria-hidden="true" className="leading-[1.3em]">
              / {pad(N)}
            </span>
            <span className="sr-only">
              Project {cur + 1} of {N}: {cc.brand}, {cc.title}
            </span>
          </p>
          <div aria-hidden="true" className="relative h-[calc(var(--brand)*0.92+34px)] animate-[vx-in_1s_var(--ease)_0.35s_backwards] max-[760px]:h-[calc(var(--brand)*0.92+52px)]">
            {CARDS.map((c, i) => (
              <div
                key={c.id}
                className={`absolute top-0 left-0 transition-[opacity,transform] duration-[600ms] ease-[var(--ease)] ${
                  i === cur ? "translate-y-0 opacity-100 delay-[60ms]" : i < cur ? "-translate-y-[42%] opacity-0" : "translate-y-[42%] opacity-0"
                }`}
              >
                <h2 className="m-0 flex items-center gap-[0.14em] whitespace-nowrap font-display text-[length:var(--brand)] leading-[0.92] tracking-[0.01em] [text-shadow:0_2px_30px_color-mix(in_srgb,var(--bg)_70%,transparent)]">
                  <i
                    className="mb-[0.08em] size-[0.17em] flex-none rounded-full shadow-[0_0_0_0.05em_color-mix(in_srgb,var(--fg)_14%,transparent)]"
                    style={{ background: c.color }}
                  />
                  {c.brand}
                </h2>
                <p className="mt-2.5 whitespace-nowrap text-[15px] font-medium max-[760px]:whitespace-normal max-[760px]:text-sm">
                  {c.title}{" "}
                  {!c.ghost && (
                    <span className="font-normal text-[var(--mute)]">
                      · {c.channels}
                      {c.year && ` · ${c.year}`}
                    </span>
                  )}
                </p>
              </div>
            ))}
          </div>
          <p
            className={`mt-[18px] flex items-center gap-2.5 font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--mute)] transition-opacity duration-500 ease-[var(--ease)] animate-[vx-in_1s_var(--ease)_0.35s_backwards] max-[760px]:hidden ${
              scrolled ? "opacity-0" : ""
            }`}
          >
            <span aria-hidden="true" className="vx-scan relative h-px w-7 overflow-hidden bg-[var(--line)]" />
            Scroll to travel · click a card to open
          </p>
        </div>

        {/* Ticks + progress bar */}
        <div className="absolute right-[var(--gut)] bottom-[clamp(22px,4.5vh,44px)] z-[2] flex flex-col items-end gap-2.5 transition-[opacity,transform] duration-[400ms] ease-[var(--ease)] animate-[vx-in_1s_var(--ease)_0.45s_backwards] group-data-[case=true]/vx:pointer-events-none group-data-[case=true]/vx:translate-y-2 group-data-[case=true]/vx:opacity-0 max-[760px]:right-[var(--gut)] max-[760px]:bottom-[22px] max-[760px]:left-[var(--gut)] max-[760px]:items-stretch">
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
                  <span className="pointer-events-none absolute bottom-[calc(100%+6px)] left-[7px] -translate-x-1/2 translate-y-1 scale-[0.92] whitespace-nowrap rounded-lg bg-[var(--fg)] px-[9px] py-[5px] font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--bg)] opacity-0 transition-[opacity,transform] duration-200 ease-[var(--ease)] group-hover/tick:translate-y-0 group-hover/tick:scale-100 group-hover/tick:opacity-100 group-focus-visible/tick:translate-y-0 group-focus-visible/tick:scale-100 group-focus-visible/tick:opacity-100">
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
              className={`inline-flex origin-top-left items-center gap-2 whitespace-nowrap rounded-full bg-[var(--fg)] py-2 pr-[13px] pl-2.5 font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--bg)] shadow-[var(--shadow)] transition-[opacity,transform] ease-[var(--spring)] [transition-duration:160ms,240ms] ${
                hover >= 0 && !isCase ? "translate-x-[18px] translate-y-[18px] scale-100 opacity-100" : "translate-x-[18px] translate-y-[18px] scale-[0.6] opacity-0"
              }`}
            >
              <i className="size-2 rounded-full shadow-[0_0_0_1.5px_color-mix(in_srgb,var(--bg)_40%,transparent)]" style={{ background: hc.color }} />
              {hc.brand}
              <b className="font-normal opacity-55">{hc.ghost ? "Soon" : "View"}</b>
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
            className="vx-slot pointer-events-none absolute top-[104px] right-[calc(min(420px,34vw)+var(--gut)+clamp(24px,4vw,72px))] bottom-20 left-[clamp(16px,4vw,72px)] grid place-items-center group-data-[case=true]/vx:pointer-events-auto max-[760px]:top-[72px] max-[760px]:right-[var(--gut)] max-[760px]:bottom-auto max-[760px]:left-[var(--gut)] max-[760px]:h-[calc((100vw-var(--gut)*2)/1.6)]"
          >
            {flat && (
              // eslint-disable-next-line @next/next/no-img-element -- data: URL painted on a canvas
              <img src={flat[shownCase]} alt="" className="size-full object-contain opacity-0 transition-opacity duration-300 group-data-[case=true]/vx:opacity-100" />
            )}
            {playing === shownCase && sc.video && (
              <video
                key={sc.video + shownCase}
                src={sc.video}
                poster={sc.img || undefined}
                autoPlay
                controls
                playsInline
                className="absolute inset-0 m-auto aspect-[1.6] max-h-full max-w-full rounded-[18px] bg-black object-cover shadow-[var(--shadow)] animate-[vx-rise_0.5s_var(--ease)_backwards]"
              />
            )}
          </div>

          <article
            key={shownCase}
            data-vx-scroll
            style={{ "--c": sc.color } as Vars}
            className="absolute top-[104px] right-[var(--gut)] bottom-20 flex w-[min(420px,34vw)] flex-col justify-center opacity-0 transition-opacity duration-200 ease-[var(--ease)] group-data-[case=true]/vx:opacity-100 max-[760px]:top-[calc(72px+(100vw-var(--gut)*2)/1.6+12px)] max-[760px]:bottom-0 max-[760px]:left-[var(--gut)] max-[760px]:w-auto max-[760px]:justify-start max-[760px]:overflow-y-auto max-[760px]:overscroll-contain max-[760px]:pt-2 max-[760px]:pb-8"
          >
            <p style={{ "--i": 0 } as Vars} className={`m-0 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] tabular-nums text-[var(--mute)] ${rise}`}>
              <i className="size-2 rounded-full bg-[var(--c)] shadow-[0_0_0_1px_var(--line)]" />
              {category.title} · {pad(REAL.indexOf(shownCase) + 1)} / {pad(REAL.length)}
              {sc.year && ` · ${sc.year}`}
            </p>
            <h2
              id="vx-case-title"
              style={{ "--i": 1 } as Vars}
              className={`mt-3.5 mb-1 font-display text-[clamp(46px,5.2vw,84px)] leading-[0.92] tracking-[0.01em] max-[760px]:mt-2.5 max-[760px]:text-[48px] ${rise}`}
            >
              {sc.brand}
            </h2>
            <p style={{ "--i": 2 } as Vars} className={`m-0 text-xl font-medium tracking-[-0.01em] max-[760px]:text-[17px] ${rise}`}>
              {sc.title}
            </p>
            <p style={{ "--i": 3 } as Vars} className={`mt-[18px] max-w-[40ch] text-[15px] leading-[1.55] text-[var(--soft)] max-[760px]:mt-3 max-[760px]:text-sm ${rise}`}>
              {sc.text}
            </p>
            {sc.stats.length > 0 && (
              <ul
                style={{ "--i": 4 } as Vars}
                className={`mt-[26px] grid list-none grid-cols-2 gap-4 border-t border-[var(--line)] p-0 pt-5 max-[760px]:mt-[18px] max-[760px]:pt-4 ${rise}`}
              >
                {sc.stats.map(([v, label]) => (
                  <li key={label}>
                    <strong className="block font-display text-[44px] leading-none font-normal tabular-nums tracking-[0.01em] max-[760px]:text-[36px]">
                      <CountUp value={v} run={isCase} reduced={reduced} />
                    </strong>
                    <span className="mt-1.5 block text-[13px] text-[var(--mute)]">{label}</span>
                  </li>
                ))}
              </ul>
            )}
            <dl style={{ "--i": 5 } as Vars} className={`mt-[22px] grid ${rise}`}>
              {[
                ["Role", sc.role],
                ["Channels", sc.channels],
              ].map(([dt, dd]) => (
                <div key={dt} className="flex justify-between gap-4 border-t border-[var(--line)] py-2.5 text-sm">
                  <dt className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--mute)]">{dt}</dt>
                  <dd className="m-0 text-right font-medium">{dd}</dd>
                </div>
              ))}
            </dl>
            <div style={{ "--i": 6 } as Vars} className={`mt-6 flex items-center justify-between gap-3 ${rise}`}>
              {sc.link ? (
                <a
                  href={sc.link}
                  target="_blank"
                  rel="noreferrer"
                  className="group/cta inline-flex h-[46px] items-center gap-2 rounded-full bg-[var(--fg)] pr-5 pl-[22px] font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--bg)] transition-transform duration-200 active:scale-[0.96]"
                >
                  Watch film
                  <svg viewBox="0 0 16 16" aria-hidden="true" className={`${icon} transition-transform duration-300 ease-[var(--spring)] group-hover/cta:translate-x-0.5 group-hover/cta:-translate-y-0.5`}>
                    <path d="M5 11 11 5M6 5h5v5" />
                  </svg>
                </a>
              ) : sc.video ? (
                <button
                  type="button"
                  onClick={() => setPlaying((p) => (p === shownCase ? null : shownCase))}
                  className="inline-flex h-[46px] items-center gap-2 rounded-full border-0 bg-[var(--fg)] pr-5 pl-[22px] font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--bg)] transition-transform duration-200 active:scale-[0.96]"
                >
                  {playing === shownCase ? "Stop film" : "Play film"}
                  <svg viewBox="0 0 16 16" aria-hidden="true" className={icon}>
                    {playing === shownCase ? <path d="M5.5 4v8M10.5 4v8" /> : <path d="M5.5 3.5v9l7-4.5z" />}
                  </svg>
                </button>
              ) : (
                <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--mute)]">Film coming soon</span>
              )}
              <div className="flex gap-1.5">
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
                    className={`group/row grid w-full grid-cols-[24px_9px_auto_1fr_auto] items-center gap-3 border-0 bg-transparent py-[11px] text-left text-base transition-colors hover:text-[var(--fg)] focus-visible:rounded-lg focus-visible:outline-offset-[-2px] max-[760px]:grid-cols-[22px_9px_1fr_auto] max-[760px]:text-[15px] ${
                      i === cur ? "text-[var(--fg)]" : "text-[var(--mute)]"
                    }`}
                  >
                    <span className="font-mono text-[11px] tabular-nums text-[var(--mute)]">{pad(k + 1)}</span>
                    <i
                      className={`size-[9px] rounded-full shadow-[0_0_0_1px_var(--line)] transition-transform duration-300 ease-[var(--spring)] group-hover/row:scale-[1.35] ${i === cur ? "scale-[1.35]" : ""}`}
                      style={{ background: c.color }}
                    />
                    <span className="font-display text-[22px] leading-none tracking-[0.02em] transition-transform duration-300 ease-[var(--ease)] group-hover/row:translate-x-1">
                      {c.brand}
                    </span>
                    <span className="truncate text-sm opacity-80 max-[760px]:hidden">{c.title}</span>
                    <span className="font-mono text-[11px] tabular-nums">{c.year}</span>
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