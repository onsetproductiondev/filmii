"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
} from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { CATEGORIES } from "@/data/work";
import { useWorkCategories } from "@/content/ContentProvider";

/* ---------------------------------------------------------------------------
 * CIRCULAR INFINITY WHEEL  ("Our work, step by step")
 *
 * The section is pinned to the screen while you scroll. Scrolling rolls a big
 * ring of cards: the ring's centre sits off-screen on the right, so the card in
 * the middle is the left-most point of the circle (straight, a little larger),
 * and the cards above / below tilt along the arc and curve away to the right.
 *
 * - Ring slots are always a multiple of the category count, so the cards repeat
 *   in the right order all the way round (a true infinity wheel).
 * - Frames are drawn straight to the DOM (no React re-render per frame).
 * - When you stop scrolling, the wheel snaps so a card is always centred.
 * - The card in the centre is always red; all the others are dark.
 *
 * Everything you are likely to tweak is in the CONFIG block below.
 * ------------------------------------------------------------------------- */

/* ===== CONFIG: colours (site theme = red + dark) ===== */
const THEME = {
  page: "#0B0A0A", // section background
  red: "#E1000F", // brand red
  ink: "#131115", // dark card
  graphite: "#1B1B1D", // lighter dark card
  text: "#EDE6DA",
  muted: "#BBBABB",
};

/* ===== CONFIG: wheel + scroll feel ===== */
const RING_RADIUS = 78; // ring radius, in % of the screen height (centre is off-screen right)
const GAP = 0.9; // distance between neighbouring card centres, in card heights
const SCROLL_LOOPS = 2; // how many times the wheel goes round while you scroll through the section
const SCREENS_PER_STEP = 0.45; // scroll distance (in screens) for one card to roll past
const SNAP_DELAY = 180; // ms after scrolling stops before the wheel snaps to a card
const SNAP_MIN = 0.12; // a scroll of this much of a card already counts: the wheel goes ON to the next card, never back
const EASE = 0.14; // how quickly the wheel catches up with the scroll (0-1)

/* ---------- derived constants ---------- */

const N = CATEGORIES.length;
const SCROLL_STEPS = N * SCROLL_LOOPS;
const SECTION_HEIGHT_SVH = SCROLL_STEPS * SCREENS_PER_STEP * 100 + 100;
const DEFAULT_SLOTS = N * 5;
const MAX_SLOTS = Math.max(N * 2, Math.ceil(48 / N) * N); // hard cap on cards in the ring

type ToneName = "red" | "ink" | "graphite";

const TONES: Record<
  ToneName,
  { bg: string; fg: string; sub: string; meta: string; rule: string; chip: string; chipFg: string; border: string }
> = {
  red: {
    bg: THEME.red,
    fg: "#EDE6DA",
    sub: "rgba(255,255,255,0.85)",
    meta: "rgba(255,255,255,0.72)",
    rule: "rgba(255,255,255,0.35)",
    chip: THEME.page,
    chipFg: "#EDE6DA",
    border: "rgba(255,255,255,0.0)",
  },
  ink: {
    bg: THEME.ink,
    fg: THEME.text,
    sub: THEME.muted,
    meta: "#8A8A8A",
    rule: "rgba(255,255,255,0.14)",
    chip: THEME.red,
    chipFg: "#EDE6DA",
    border: "rgba(255,255,255,0.10)",
  },
  graphite: {
    bg: THEME.graphite,
    fg: THEME.text,
    sub: THEME.muted,
    meta: "#8A8A8A",
    rule: "rgba(255,255,255,0.16)",
    chip: "#EDE6DA",
    chipFg: THEME.page,
    border: "rgba(255,255,255,0.12)",
  },
};

/**
 * Card colour follows the wheel, not the category:
 * the card in the centre is always red, the rest alternate dark / graphite
 * so two neighbouring dark cards never look the same.
 */
const toneForSlot = (k: number, centreSlot: number): ToneName =>
  k === centreSlot ? "red" : k % 2 === 0 ? "ink" : "graphite";

/** smooth colour change when a card rolls into / out of the centre */
const TONE_TRANSITION = "background-color 350ms ease, color 350ms ease, border-color 350ms ease";

/* ---------- helpers ---------- */

const mod = (v: number, n: number) => ((v % n) + n) % n;
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const smooth = (t: number) => {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
};
const pad = (n: number) => String(n).padStart(2, "0");

const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

interface Geo {
  wide: boolean; // desktop layout (header on the left) or stacked (small screens)
  cardW: number;
  cardH: number;
  radius: number; // px
  step: number; // radians between neighbouring slots
  slots: number; // slots round the whole ring (always a multiple of N)
  anchorX: number; // centre of the active card, px (in the stage)
  anchorY: number;
}

function computeGeo(width: number, height: number): Geo {
  const wide = width >= 1024;
  const cardW = wide ? Math.min(width * 0.3, 460) : Math.min(width * 0.72, 420);
  const cardH = (cardW * 9) / 16;
  const radius = (RING_RADIUS / 100) * height;

  // pack the ring so neighbouring cards sit right next to each other at any screen size
  const chord = Math.min(radius * 0.9, cardH * GAP);
  const stepGuess = 2 * Math.asin(Math.min(0.9, chord / (2 * radius)));
  const rough = Math.max(N + 4, Math.round((Math.PI * 2) / stepGuess));
  // SAFETY: a 0px / tiny stage (DevTools opening, device switch, rotation) used to give
  // Infinity / NaN / thousands of slots, which froze the tab. Always keep it a sane number.
  const raw = Math.round(rough / N) * N;
  const slots = Number.isFinite(raw) ? clamp(raw, N * 2, MAX_SLOTS) : DEFAULT_SLOTS;

  return {
    wide,
    cardW,
    cardH,
    radius,
    step: (Math.PI * 2) / slots,
    slots,
    anchorX: width * (wide ? 0.55 : 0.5),
    anchorY: height * (wide ? 0.5 : 0.57),
  };
}

/* ---------- component ---------- */

export default function WorkTimeline() {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);
  const slotRefs = useRef<(HTMLDivElement | null)[]>([]);
  const geoRef = useRef<Geo>(computeGeo(1440, 900));
  const reduceRef = useRef(false);
  const touchRef = useRef(false); // phone / tablet (coarse pointer)

  // all animation state lives in a ref: frames never go through React
  const m = useRef({
    pos: 0, // where the wheel is now (in cards)
    target: 0, // where the scroll says it should be
    vel: 0,
    raf: 0,
    snap: 0,
    lastY: 0, // page position at the last scroll event
    dir: 1, // which way the visitor scrolls: 1 = down, -1 = up
    touching: false,
  });

  const [slots, setSlots] = useState(DEFAULT_SLOTS);
  const [active, setActive] = useState(0);
  const activeRef = useRef(0);
  // which slot of the ring is in the centre right now (that card turns red)
  const [centreSlot, setCentreSlot] = useState(0);
  const centreSlotRef = useRef(0);

  // PERF: section position cached here, so scrolling never has to measure the page
  const metrics = useRef({ top: 0, total: 0 });
  // PERF: last values written to each card, so we only touch the DOM when something changed
  const lastZ = useRef<number[]>([]);
  const lastPE = useRef<boolean[]>([]);
  const lastVis = useRef<boolean[]>([]);

  /* -- draw one frame -- */
  const render = useCallback(() => {
    const s = m.current;
    const g = geoRef.current;

    // which way the wheel is rolling, and how hard
    const dir = Math.sign(s.vel);
    const ramp = Math.min(1, Math.abs(s.vel) / 0.008);

    for (let k = 0; k < g.slots; k++) {
      const el = slotRefs.current[k];

      if (!el) continue;

      let theta = (k - s.pos) * g.step;

      theta = Math.atan2(Math.sin(theta), Math.cos(theta)); // keep in -PI..PI

      const at = Math.abs(theta);

      if (at > Math.PI * 0.6) {
        // hidden card: drop its GPU layer too (saves phone memory)
        if (lastVis.current[k] !== false) {
          lastVis.current[k] = false;
          el.style.visibility = "hidden";
          el.style.willChange = "auto";
        }
        continue;
      }

      const x = g.radius * (1 - Math.cos(theta)); // 0 at the apex, grows to the right
      const y = g.radius * Math.sin(theta);
      const rot = (theta * 180) / Math.PI;
      const cards = at / g.step; // distance from the centre, in cards

      const near = Math.max(0, 1 - cards);
      const base = 0.86 + near * 0.16;
      // the card coming in peaks slightly bigger, then settles while the wheel keeps rolling
      const along = clamp((theta / g.step) * dir, -1, 1);
      const swell = 0.2 * ramp * Math.exp(-Math.pow((along - 0.45) / 0.45, 2));
      const scale = base + swell;
      // desktop: far cards fade softly.
      // small screens: neighbours are dimmed so they don't fight the header, the rest vanish
      const fade = g.wide
        ? 1 - 0.7 * smooth((cards - 1.6) / 2)
        : cards <= 1
          ? 1 - 0.6 * smooth(cards)
          : 0.4 * (1 - smooth((cards - 1) / 0.7));

      el.style.transform = `translate3d(${(g.anchorX + x).toFixed(2)}px, ${(g.anchorY + y).toFixed(
        2,
      )}px, 0) rotate(${rot.toFixed(3)}deg) scale(${scale.toFixed(4)})`;
      el.style.opacity = fade.toFixed(3);

      // stacking order + clickability only change when a card moves past a neighbour
      const z = Math.round(scale * 100);

      if (lastZ.current[k] !== z) {
        lastZ.current[k] = z;
        el.style.zIndex = String(z);
      }

      const pe = cards < 2.2;

      if (lastPE.current[k] !== pe) {
        lastPE.current[k] = pe;
        el.style.pointerEvents = pe ? "auto" : "none";
      }

      if (lastVis.current[k] !== true) {
        lastVis.current[k] = true;
        el.style.visibility = "visible";
        el.style.willChange = "transform, opacity";
      }
    }

    const slot = mod(Math.round(s.pos), g.slots);
    const idx = slot % N;

    // only re-render when a new card reaches the centre, never on every frame
    if (slot !== centreSlotRef.current) {
      centreSlotRef.current = slot;
      setCentreSlot(slot);
    }

    if (idx !== activeRef.current) {
      activeRef.current = idx;
      setActive(idx);
    }
  }, []);

  // one animation frame: ease the wheel towards the scroll position, keep going until it arrives
  const frame = useRef<() => void>(() => {});

  useEffect(() => {
    frame.current = () => {
      const s = m.current;
      const prev = s.pos;
      const eased = reduceRef.current ? s.target : prev + (s.target - prev) * EASE;
      const next = Math.abs(s.target - eased) < 0.0005 ? s.target : eased;

      s.vel = s.vel * 0.75 + (next - prev) * 0.25;
      s.pos = next;

      if (next === s.target) s.vel = 0;

      render();
      s.raf = next === s.target ? 0 : requestAnimationFrame(() => frame.current());
    };
  }, [render]);

  const kick = useCallback(() => {
    if (!m.current.raf) m.current.raf = requestAnimationFrame(() => frame.current());
  }, []);

  /* -- PERF: measure where the section sits on the page. Only on load / resize, never per scroll -- */
  const measure = useCallback(() => {
    const el = sectionRef.current;
    const stage = stageRef.current;

    if (!el || !stage) return;

    metrics.current.top = el.getBoundingClientRect().top + window.scrollY;
    metrics.current.total = el.offsetHeight - stage.offsetHeight;
  }, []);

  /** 0 → 1 through the section, from the cached numbers (no layout read) */
  const progressNow = useCallback(() => {
    const { top, total } = metrics.current;

    return total > 0 ? clamp((window.scrollY - top) / total, 0, 1) : 0;
  }, []);

  /* -- size the cards / ring to the screen (transforms only, the page height never changes) -- */
  const applyLayout = useCallback(() => {
    const stage = stageRef.current;

    measure();

    if (!stage) return;

    // the stage has no size for a moment (hidden / DevTools resizing): keep the last layout
    if (stage.clientWidth < 50 || stage.clientHeight < 50) return;

    const g = computeGeo(stage.clientWidth, stage.clientHeight);

    geoRef.current = g;

    slotRefs.current.forEach((el) => {
      if (!el) return;

      el.style.width = `${g.cardW}px`;
      el.style.height = `${g.cardH}px`;
      el.style.marginLeft = `${-g.cardW / 2}px`;
      el.style.marginTop = `${-g.cardH / 2}px`;
      el.style.fontSize = `${(g.cardW * 0.115).toFixed(2)}px`; // card text scales with the card
    });

    // faint guide ring the cards ride on: its left-most point is the active card's centre
    const ring = ringRef.current;

    if (ring) {
      ring.style.width = ring.style.height = `${g.radius * 2}px`;
      ring.style.left = `${g.anchorX}px`;
      ring.style.top = `${g.anchorY - g.radius}px`;
    }

    // red glow behind the active card
    const glow = glowRef.current;

    if (glow) {
      const size = g.cardW * 2.2;

      glow.style.width = glow.style.height = `${size}px`;
      glow.style.left = `${g.anchorX - size / 2}px`;
      glow.style.top = `${g.anchorY - size / 2}px`;
    }

    setSlots((prev) => (prev === g.slots ? prev : g.slots));
    render();
  }, [render, measure]);

  /* -- page scroll -> wheel position -- */
  const scrollToCard = useCallback(
    (i: number) => {
      measure(); // one fresh measure is fine here: it only runs on a click / snap, not every scroll

      const idx = clamp(i, 0, SCROLL_STEPS);
      const { top: sectionTop, total } = metrics.current;
      const top = sectionTop + (idx / SCROLL_STEPS) * total;

      if (Math.abs(window.scrollY - top) > 2) {
        window.scrollTo({ top, behavior: reduceRef.current ? "auto" : "smooth" });
      }
    },
    [measure],
  );

  const readScroll = useCallback(() => {
    const s = m.current;
    const progress = progressNow();

    s.target = progress * SCROLL_STEPS;
    if (window.scrollY !== s.lastY) s.dir = window.scrollY > s.lastY ? 1 : -1;
    s.lastY = window.scrollY;
    kick();

    window.clearTimeout(s.snap);

    if (progress <= 0 || progress >= 1) return;

    if (touchRef.current) {
      // PHONES: never move the page. Scrolling the page from JS while the finger / momentum
      // is still moving it makes the page jump back. Instead the WHEEL settles on the
      // nearest card by itself once scrolling stops; the page stays where the user left it.
      s.snap = window.setTimeout(() => {
        s.target = Math.round(s.target);
        kick();
      }, SNAP_DELAY);
    } else if (!s.touching) {
      // DESKTOP: when scrolling stops between two cards, carry on to the next one in the same direction.
      // (Going to the nearest card pulled small scrolls back, so the page felt stuck.)
      s.snap = window.setTimeout(() => {
        const near = Math.round(s.target);
        const next = s.dir > 0 ? Math.ceil(s.target) : Math.floor(s.target);
        scrollToCard(Math.abs(s.target - near) < SNAP_MIN ? near : next);
      }, SNAP_DELAY);
    }
  }, [kick, scrollToCard, progressNow]);

  useIsoLayoutEffect(() => {
    reduceRef.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    touchRef.current = window.matchMedia("(pointer: coarse)").matches;
    applyLayout();

    // start exactly where the page already is (reload / Back button), without spinning
    m.current.target = m.current.pos = progressNow() * SCROLL_STEPS;
    render();
  }, [applyLayout, render, progressNow]);

  // new slot elements (after a resize changed the ring size) need sizing + placing
  useIsoLayoutEffect(() => {
    applyLayout();
  }, [slots, applyLayout]);

  useEffect(() => {
    const stage = stageRef.current;
    const s = m.current;

    const onTouchStart = () => {
      s.touching = true;
      window.clearTimeout(s.snap);
    };
    const onTouchEnd = () => {
      s.touching = false;
      readScroll();
    };

    window.addEventListener("scroll", readScroll, { passive: true });
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    window.addEventListener("touchcancel", onTouchEnd, { passive: true });

    const observer = stage ? new ResizeObserver(applyLayout) : null;

    if (stage) observer?.observe(stage);

    // PERF: sections above can change height after load (images, fonts, cart, etc.).
    // Re-measure only then, instead of measuring on every scroll event.
    const pageObserver = new ResizeObserver(() => {
      measure();
      readScroll();
    });

    pageObserver.observe(document.body);
    window.addEventListener("load", measure);

    return () => {
      window.removeEventListener("scroll", readScroll);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("touchcancel", onTouchEnd);
      window.removeEventListener("load", measure);
      observer?.disconnect();
      pageObserver.disconnect();
      cancelAnimationFrame(s.raf);
      s.raf = 0;
      window.clearTimeout(s.snap);
    };
  }, [readScroll, applyLayout, measure]);

  const onCardClick = (e: MouseEvent, k: number) => {
    const g = geoRef.current;
    const current = Math.round(m.current.pos);
    let d = mod(k - current, g.slots);

    if (d > g.slots / 2) d -= g.slots; // shortest way round

    if (d === 0) {
      // the centred card opens its page; remember where we were so "Back" returns here
      try {
        sessionStorage.setItem("onset_home_scroll", String(Math.round(window.scrollY)));
      } catch {
        // ignore
      }

      return;
    }

    // a side card: roll it to the centre first
    e.preventDefault();
    scrollToCard(current + d);
  };

  const liveWork = useWorkCategories(); // for the project counts
  const activeCategory = CATEGORIES[active];

  // The category in the centre is probably the next click: fetch its pictures now, so its orbit opens with them ready
  const wanted = liveWork.find((c) => c.slug === activeCategory.slug)?.items.flatMap((it) => it.posterSrc ?? []).join("\n") ?? "";
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !wanted) return;
    let timer = 0;
    const seen = new IntersectionObserver(([entry]) => {
      window.clearTimeout(timer);
      if (!entry?.isIntersecting) return;
      timer = window.setTimeout(() => {
        for (const src of wanted.split("\n")) new Image().src = src;
        seen.disconnect();
      }, 350);
    });
    seen.observe(stage);
    return () => {
      window.clearTimeout(timer);
      seen.disconnect();
    };
  }, [wanted]);

  return (
    <section
      ref={sectionRef}
      id="work-categories"
      data-steps={SCROLL_STEPS} // read by scroll-to-hash.tsx
      aria-label="Our work, step by step"
      className="relative bg-grain"
      style={{ height: `${SECTION_HEIGHT_SVH}svh` }}
    >
      <div
        ref={stageRef}
        className="sticky top-0 h-[100svh] w-full overflow-hidden bg-grain"
      >
        {/* backdrop: red glow + guide ring */}
        <div
          ref={glowRef}
          aria-hidden="true"
          className="pointer-events-none absolute rounded-full"
          style={{ background: "radial-gradient(closest-side, rgba(225,0,15,0.099), rgba(225,0,15,0.0) 70%)" }}
        />
        <div
          ref={ringRef}
          aria-hidden="true"
          className="pointer-events-none absolute rounded-full border border-white/[0.07]"
        />

        {/* the wheel */}
        <div className="absolute inset-0">
          {Array.from({ length: slots }, (_, k) => {
            const i = k % N;
            const category = CATEGORIES[i];
            const tone = TONES[toneForSlot(k, centreSlot)];
            const projects = liveWork.find((c) => c.slug === category.slug)?.items.length ?? 0;

            return (
              <div
                key={k}
                ref={(el) => {
                  slotRefs.current[k] = el;
                }}
                aria-hidden="true"
                className="absolute left-0 top-0"
                style={{ opacity: 0, visibility: "hidden", width: 300, height: 169, fontSize: 34 }}
              >
                <Link
                  href={`/work/${category.slug}`}
                  tabIndex={-1}
                  draggable={false}
                  onClick={(e) => onCardClick(e, k)}
                  className="relative flex h-full w-full select-none flex-col justify-between overflow-hidden rounded-[0.45em] p-[0.3em] shadow-[0_22px_50px_-15px_rgba(0,0,0,0.75)]"
                  style={{
                    backgroundColor: tone.bg,
                    color: tone.fg,
                    border: `1px solid ${tone.border}`,
                    transition: TONE_TRANSITION,
                  }}
                >
                  <span
                    className="flex items-center justify-between font-mono text-[max(9px,0.2em)] uppercase tracking-[0.22em]"
                    style={{ color: tone.meta, transition: TONE_TRANSITION }}
                  >
                    <span>ONSET / {pad(i + 1)}</span>
                    <span>{projects ? `${projects} project${projects > 1 ? "s" : ""}` : "Coming soon"}</span>
                  </span>

                  <span className="pointer-events-none absolute right-[0.3em] top-1/2 -translate-y-1/2 font-display text-[2.4em] leading-none opacity-[0.08]">
                    {pad(i + 1)}
                  </span>

                  <span className="block">
                    <span className="block font-display text-[1em] leading-[0.95]">
                      {category.title}
                    </span>
                    <span
                      className="mt-[0.16em] flex items-end justify-between gap-[0.3em] border-t pt-[0.16em]"
                      style={{ borderColor: tone.rule, transition: TONE_TRANSITION }}
                    >
                      <span
                        className="line-clamp-2 text-[max(11px,0.3em)] leading-snug"
                        style={{ color: tone.sub, transition: TONE_TRANSITION }}
                      >
                        {category.tagline}
                      </span>
                      <span
                        className="grid size-[0.85em] shrink-0 place-items-center rounded-full"
                        style={{ backgroundColor: tone.chip, color: tone.chipFg, transition: TONE_TRANSITION }}
                      >
                        <ArrowUpRight className="size-[48%]" />
                      </span>
                    </span>
                  </span>
                </Link>
              </div>
            );
          })}
        </div>

        {/* soft fade behind the header on small screens, so the text stays readable */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-[150] h-[38%] bg-gradient-to-b from-[#0B0A0A] via-[#0B0A0A]/85 to-transparent lg:hidden"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 z-[150] h-[18%] bg-gradient-to-t from-[#0B0A0A] via-[#0B0A0A]/80 to-transparent lg:hidden"
        />

        {/* header: title */}
        <div className="pointer-events-none absolute inset-x-5 top-20 z-[200] sm:inset-x-8 lg:inset-x-auto lg:left-10 lg:top-1/2 lg:w-[min(34vw,460px)] lg:-translate-y-1/2 xl:left-14">
          <h2 className="font-display text-[1.36rem] leading-[0.95] text-white sm:text-4xl lg:text-[2.6rem]">
            Our work,
            <br />
            <span className="serif-em">frame</span> by frame
          </h2>

          {/* screen readers still hear which category is in the centre */}
          <p className="sr-only" aria-live="polite">
            {activeCategory.title}
          </p>
        </div>

        {/* keyboard / screen-reader access: the wheel itself is decorative */}
        <nav aria-label="Work categories" className="sr-only">
          <ul>
            {CATEGORIES.map((c) => (
              <li key={c.slug}>
                <Link href={`/work/${c.slug}`}>{c.title}</Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </section>
  );
}