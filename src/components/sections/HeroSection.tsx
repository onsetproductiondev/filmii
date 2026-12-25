"use client";

/* =============================================================
 * HERO + SHOWREEL REVEAL
 *
 *  1. Big two-line headline in the centre with six hanging
 *     "production pass" cards around it (lanyard + photo +
 *     caption). They follow the mouse a little and swing.
 *     Noise background that drifts with scroll.
 *  2. ONE scroll (even a tiny one) plays the whole reveal on its
 *     own (time-based, not tied to how far you scrolled):
 *       - the strap of the "breaking" card SNAPS, the card jolts,
 *         tumbles round to HORIZONTAL and falls with gravity to the
 *         bottom of the hero, lands with a bounce + red impact glow
 *         (the other cards fly off, the headline fades)
 *       - the showreel then grows out of the landed card to FULL SCREEN.
 *     Scroll back to the very top and it plays in reverse: the
 *     video shrinks back into the card on the floor, the card is
 *     lifted back up, swings onto its hook and the strap re-joins.
 *  3. Full screen: the caption rises, then highlights letter by
 *     letter as you keep scrolling: "From SHOOT, to GRADE, to SCREEN."
 *  4. Only after the line is fully highlighted does the page
 *     carry on scrolling (the section unpins).
 *
 * SOUND / PLAYBACK (same rules as before)
 *  - Hero at rest: paused. During the reveal: plays muted.
 *  - Near full screen: sound turns on (if the browser allows it;
 *    otherwise the first click / tap / key press turns it on).
 *  - Scroll past the section: video + sound stop.
 *  - Space bar (full screen): pause / play.
 *  - Tap / click the video: sound on if muted, else pause / play.
 *
 * CARDS: edit HERO_CARDS below (photo, title, position).
 *        Phones show only two cards: the breaking (video) card and
 *        "Every frame matters". The rest have `mobile: null`.
 *        `breaks: true` marks the card that snaps into the video.
 *
 * PERFORMANCE: every reveal movement is a CSS transition / keyframe
 * animation (transform + opacity, plus one clip-path on the video
 * window), so the browser runs it smoothly: no blur filters and
 * no per-frame JavaScript.
 * The video stays paused (poster only) until the reveal starts.
 * ============================================================= */

import {
  animate,
  AnimatePresence,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
} from "framer-motion";
import Image from "next/image";
import { ArrowDown, Pause, Play, Volume2, VolumeX } from "lucide-react";
import { useSound } from "@/components/fx/SoundProvider";
import { forwardRef, useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";

/* ---------- Content (edit freely) ---------- */

// Photos used on the cards: swap for your own (local "/images/..." or Unsplash).
// Each card has its own photo now (no repeats).
const PHOTOS = {
  showreel: "https://images.unsplash.com/photo-1598899134739-24c46f58b8c0?q=80&w=700&auto=format&fit=crop", // breaking (video) card
  onSet: "https://images.unsplash.com/photo-1517604931442-7e0c8ed2963c?q=80&w=700&auto=format&fit=crop",
  lens: "https://images.unsplash.com/photo-1617788138017-80ad40651399?q=80&w=700&auto=format&fit=crop",
  camera: "https://images.unsplash.com/photo-1524712245354-2c4e5e7121c0?q=80&w=700&auto=format&fit=crop",
  gear: "https://images.unsplash.com/photo-1612544409025-e1f6a56c1152?q=80&w=700&auto=format&fit=crop",
  lighting: "https://images.unsplash.com/photo-1563245372-f21724e3856d?q=80&w=700&auto=format&fit=crop",
};

type HeroCard = {
  title: string;
  src: string;
  /* desktop / tablet position (centre of the card) and width */
  left: string;
  top: string;
  width: string;
  /* phones: null = hidden */
  mobile: { left: string; top: string; width: string } | null;
  /* phones: only when the screen is tall enough (≥ 700px), so it never covers the text */
  tallOnly?: boolean;
  tilt: number; // resting rotation (deg)
  depth: number; // how far it follows the mouse (px)
  opacity?: number;
  z: number;
  /* where it flies on the first scroll (ignored for the breaking card) */
  scatter: { x: string; y: string; rotate: number };
  /* true = this is the card that snaps and turns into the video.
     It fades out under the video as the showreel grows out of it. */
  breaks?: boolean;
};

const HERO_CARDS: HeroCard[] = [
  {
    title: "On the set", src: PHOTOS.showreel, breaks: true,
    left: "9%", top: "37%", width: "clamp(140px, 9.9vw, 230px)",
    mobile: { left: "13%", top: "21%", width: "92px" },
    tilt: -12, depth: 22, z: 5, scatter: { x: "-125vw", y: "-35vh", rotate: -65 },
  },
  {
    title: "Every frame matters", src: PHOTOS.onSet,
    left: "91%", top: "34%", width: "clamp(140px, 9.9vw, 230px)",
    mobile: { left: "88%", top: "22%", width: "92px" },
    tilt: 11, depth: -18, z: 5, scatter: { x: "90vw", y: "-35vh", rotate: 70 },
  },
  {
    title: "Made to be seen", src: PHOTOS.lens,
    left: "22%", top: "73%", width: "clamp(118px, 8.2vw, 195px)",
    // Phones: fills the empty bottom corner (hidden on short phones, see tallOnly)
    mobile: { left: "14%", top: "79%", width: "84px" },
    tallOnly: true,
    tilt: 8, depth: 14, z: 4, scatter: { x: "-70vw", y: "85vh", rotate: -85 },
  },
  {
    title: "Behind the vision", src: PHOTOS.camera,
    left: "31%", top: "15%", width: "clamp(70px, 5.2vw, 125px)",
    mobile: null,
    tilt: -8, depth: 8, opacity: 0.45, z: 2, scatter: { x: "-60vw", y: "-100vh", rotate: -50 },
  },
  {
    title: "A different perspective", src: PHOTOS.gear,
    left: "69%", top: "14%", width: "clamp(70px, 5.1vw, 125px)",
    mobile: null,
    tilt: 9, depth: -9, opacity: 0.35, z: 2, scatter: { x: "60vw", y: "-100vh", rotate: 60 },
  },
  {
    title: "The tools. The craft.", src: PHOTOS.lighting,
    left: "80%", top: "75%", width: "clamp(122px, 8.5vw, 200px)",
    mobile: { left: "87%", top: "80%", width: "84px" },
    tallOnly: true,
    tilt: -7, depth: -16, z: 4, scatter: { x: "80vw", y: "85vh", rotate: 95 },
  },
];

// const EYEBROW = "Independent vision. Cinematic impact.";
// const SERVICES = ["Direction", "Production", "Post", "Rentals"];

const HEADLINE = { line2Em: "expensive." };

/* ---------------------------------------------------------
 * "look": the two o's are a pair of eyes. The pupils follow the
 * mouse on a computer, wander slowly on phones, and blink now and then.
 * Screen readers still read the word "look".
 * --------------------------------------------------------- */
function LookWord() {
  const eyesRef = useRef<(HTMLSpanElement | null)[]>([]);

  useEffect(() => {
    const pupils = () => eyesRef.current.filter(Boolean) as HTMLSpanElement[];
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;

    const lookAt = (x: number, y: number) => {
      for (const pupil of pupils()) {
        const eye = pupil.parentElement;
        if (!eye) continue;
        const r = eye.getBoundingClientRect();
        const dx = x - (r.left + r.width / 2);
        const dy = y - (r.top + r.height / 2);
        const dist = Math.hypot(dx, dy) || 1;
        const reach = r.width * 0.2 * Math.min(dist / 160, 1);
        pupil.style.transform = `translate(calc(-50% + ${(dx / dist) * reach}px), calc(-50% + ${(dy / dist) * reach}px))`;
      }
    };

    // Computer: follow the mouse
    if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
      let frame = 0;
      const onMove = (e: globalThis.PointerEvent) => {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => lookAt(e.clientX, e.clientY));
      };
      window.addEventListener("pointermove", onMove, { passive: true });
      return () => {
        cancelAnimationFrame(frame);
        window.removeEventListener("pointermove", onMove);
      };
    }

    // Phones: glance around on their own
    const id = window.setInterval(() => {
      const a = Math.random() * Math.PI * 2;
      lookAt(window.innerWidth / 2 + Math.cos(a) * 400, window.innerHeight / 2 + Math.sin(a) * 400);
    }, 2200);
    return () => window.clearInterval(id);
  }, []);

  return (
    <span className="font-normal text-white">
      <span className="sr-only">look</span>
      <span aria-hidden>
        l
        {[0, 1].map((i) => (
          <span key={i} className="look-eye">
            <span
              ref={(el) => {
                eyesRef.current[i] = el;
              }}
              className="look-pupil"
            />
          </span>
        ))}
        k
      </span>
    </span>
  );
}

const SUBTEXT =
  "Onset is a team of directors, cinematographers and editors who partner with artists and brands to shoot music videos, EPs and commercials — and rent out the cinema gear to make them.";

// Caption on the full-screen video. The last step lights up red.
const STEPS = [
  { lead: "From", word: "SHOOT," },
  { lead: "to", word: "GRADE," },
  { lead: "to", word: "SCREEN." },
];

/* ---------- Scroll timeline (0 → 1 across the pinned section) ---------- */

// The reveal itself is time-based (one scroll = full screen), see the choreography below.
const HIGHLIGHT: [number, number] = [0.06, 0.84]; // caption lights up letter by letter
// 0.84 → 1: short hold on the complete line, then the page scrolls on
const STOP_AT = 0.999; // video + sound stop once the section has scrolled away

// ---- Reveal choreography (seconds) ----
// Forward:  0.00  strap snaps, card jolts up
//           0.10  card tumbles to horizontal and falls (gravity)       } FALL
//           0.76  lands on the floor, bounces, settles + impact glow   }
//           0.92  video grows out of the landed card to full screen (GROW_IN)
// Reverse:  video shrinks back into the card on the floor (GROW_OUT),
//           then the card is lifted, swings back onto its hook (REHANG)
const FALL = 1.05;
const LAND_AT = FALL * 0.72; // when it hits the floor (matches the keyframes)
const GROW_DELAY = 0.92;
const GROW_IN = 1.25;
const GROW_OUT = 0.9;
const REHANG = 1.15;
const REVEAL_IN = GROW_DELAY + GROW_IN; // total forward time
const REVEAL_EASE: [number, number, number, number] = [0.76, 0, 0.18, 1];
const REVEAL_CSS_EASE = "cubic-bezier(0.76, 0, 0.18, 1)";
// Overshoot (used when the strap re-joins)
const REHANG_EASE = "cubic-bezier(0.34, 1.56, 0.64, 1)";
// Where the card lands: this far above the bottom edge (fraction of screen height),
// and pulled this much of the way towards the centre horizontally
const LANDING = { bottom: 0.07, toCentre: 0.35 };

// Keyframes for the fall / re-hang / impact (each step has its own easing).
// --fx / --fy / --fr = landing offset and angle, set per screen size.
const HERO_KEYFRAMES = `
@keyframes onset-swing{0%,100%{transform:rotate(-1.2deg)}50%{transform:rotate(1.2deg)}}
@keyframes onset-fall{
  0%{transform:translate3d(0,0,0) rotate(0deg);animation-timing-function:cubic-bezier(.2,.8,.4,1)}
  10%{transform:translate3d(0,-1.6vh,0) rotate(-7deg);animation-timing-function:cubic-bezier(.55,0,1,.45)}
  72%{transform:translate3d(var(--fx),var(--fy),0) rotate(var(--fr));animation-timing-function:cubic-bezier(.2,.7,.4,1)}
  84%{transform:translate3d(var(--fx),calc(var(--fy) - 2.4vh),0) rotate(calc(var(--fr) - 5deg));animation-timing-function:cubic-bezier(.6,0,.8,.5)}
  93%{transform:translate3d(var(--fx),calc(var(--fy) - 0.5vh),0) rotate(calc(var(--fr) + 1.5deg));animation-timing-function:ease-in}
  100%{transform:translate3d(var(--fx),var(--fy),0) rotate(var(--fr))}
}
@keyframes onset-rehang{
  0%{transform:translate3d(var(--fx),var(--fy),0) rotate(var(--fr));animation-timing-function:cubic-bezier(.5,0,.2,1)}
  55%{transform:translate3d(0,-2.5vh,0) rotate(-9deg);animation-timing-function:cubic-bezier(.4,0,.6,1)}
  75%{transform:translate3d(0,.6vh,0) rotate(5deg);animation-timing-function:ease-in-out}
  90%{transform:translate3d(0,0,0) rotate(-2deg);animation-timing-function:ease-in-out}
  100%{transform:translate3d(0,0,0) rotate(0deg)}
}
@keyframes onset-impact{
  0%{transform:translate(-50%,-50%) scale(.25,.25);opacity:0}
  20%{opacity:1}
  100%{transform:translate(-50%,-50%) scale(1.9,1);opacity:0}
}`;

// The reveal starts after this much scroll progress (a single wheel tick / swipe),
// and plays back in reverse only when you return below BACK_AT (the very top)
const REVEAL_AT = 0.006;
const BACK_AT = 0.002;

// Noise tile size (matches .bg-grain in globals.css) and drift speeds
const NOISE_TILE = 160;
const NOISE_SPEED = 0.55; // noise moves this much per px scrolled
const GLOW_SPEED = 0.22;

/* ---------- Helpers ---------- */

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const progressIn = (p: number, [a, b]: [number, number]) => clamp01((p - a) / (b - a));
const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];

const FULL_CLIP = "inset(0px 0px 0px 0px round 0px)";

/* The full-screen video layer, cropped to the landed card's shape (flat = landscape)
   and scaled / moved onto it. Works for any screen shape (phones use the 9:16 video). */
function videoInCard(W: number, H: number, cx: number, cy: number, cardW: number, cardH: number) {
  const A = cardW / cardH; // landed card aspect (wider than tall)
  let s: number;
  let insetX = 0;
  let insetY = 0;
  if (W / H > A) {
    s = cardH / H; // crop the sides
    insetX = (W - H * A) / 2;
  } else {
    s = cardW / W; // crop top + bottom
    insetY = (H - W / A) / 2;
  }
  const radius = (Math.min(cardW, cardH) * 0.058) / s; // the pass's rounded corners
  return {
    video: `translate3d(${cx - W / 2}px,${cy - H / 2}px,0) rotate(0deg) scale(${s})`,
    clip: `inset(${insetY}px ${insetX}px ${insetY}px ${insetX}px round ${radius}px)`,
  };
}

interface CardBox {
  x: number; // centre of the card, px from the hero's left
  y: number; // px from the hero's top
  w: number; // card width (upright)
  h: number; // card height (upright)
}

interface Layout {
  W: number;
  H: number;
  card: CardBox | null; // the breaking card (measured at rest)
  mobile: boolean; // narrow screen (< 768px)
  portrait: boolean; // taller than wide → use the 9:16 video
  ctaBottom: number; // bottom edge of the "Start a project" button (px from top)
}

interface HeroSectionProps {
  /** Starts the entrance animation (after the loading screen). */
  ready?: boolean;
  videoSrc?: string;
  /** 9:16 video used on portrait screens (phones). */
  mobileVideoSrc?: string;
  posterSrc?: string;
  mobilePosterSrc?: string;
  /** Called with true while the video fills the screen. */
  onFullscreenChange?: (fullscreen: boolean) => void;
}

export default function HeroSection({
  ready = true,
  videoSrc = "/showcase_video.mp4",
  mobileVideoSrc = "/showcase_video_vertical.mp4",
  posterSrc = "/showcase_poster.jpg",
  mobilePosterSrc = "/showcase_poster_vertical.jpg",
  onFullscreenChange,
}: HeroSectionProps) {
  const { playHoverSound, playShutterSound } = useSound();
  const sectionRef = useRef<HTMLElement>(null);
  const stickyRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  // True while the video file is unloaded (see stopVideo)
  const releasedRef = useRef(false);
  // Latest video file (so playVideo can put it back after an unload)
  const srcRef = useRef<string | undefined>(undefined);
  const contentRef = useRef<HTMLDivElement>(null);

  const [layoutState, setLayoutState] = useState<Layout | null>(null);
  const [muted, setMuted] = useState(true);
  const [controlsOn, setControlsOn] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [isFull, setIsFull] = useState(false);
  const [soundBlocked, setSoundBlocked] = useState(false);
  const [flash, setFlash] = useState<{ id: number; playing: boolean } | null>(null);

  const inViewRef = useRef(false);
  const fullscreenRef = useRef(false);
  const zoneRef = useRef<"preview" | "full" | "past">("preview");
  const userPausedRef = useRef(false);
  const userMutedRef = useRef(false);
  const flashIdRef = useRef(0);

  const breakCardRef = useRef<HTMLDivElement>(null);
  const layout = useMotionValue<Layout>({ W: 1, H: 1, card: null, mobile: false, portrait: false, ctaBottom: 0 });

  // Progress through the pinned section
  const { scrollYProgress: p } = useScroll({
    target: sectionRef,
    offset: ["start start", "end end"],
  });
  // Raw page scroll, for the background drift
  const { scrollY } = useScroll();

  /* ---------- Measure the screen (and where the button ends) ---------- */
  useEffect(() => {
    const sticky = stickyRef.current;
    if (!sticky) return;

    const measure = () => {
      const W = sticky.clientWidth;
      const H = sticky.clientHeight;
      // offsetTop ignores transforms, so the entrance animation doesn't affect this
      const content = contentRef.current;
      const ctaBottom = content ? content.offsetTop + content.offsetHeight : 0;
      // Breaking card: its position box is never transformed by the animations,
      // so this is always its resting place
      let card: CardBox | null = null;
      const cardEl = breakCardRef.current;
      if (cardEl && cardEl.offsetWidth > 0) {
        const s = sticky.getBoundingClientRect();
        const r = cardEl.getBoundingClientRect();
        card = { x: r.left - s.left + r.width / 2, y: r.top - s.top + r.height / 2, w: r.width, h: r.height };
      }
      const next = { W, H, card, mobile: W < 768, portrait: W / H < 1, ctaBottom };
      layout.set(next);
      setLayoutState((prev) =>
        prev &&
        prev.mobile === next.mobile &&
        prev.portrait === next.portrait &&
        prev.W === W &&
        prev.H === H &&
        prev.card?.x === card?.x &&
        prev.card?.y === card?.y &&
        prev.card?.w === card?.w
          ? prev
          : next,
      );
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(sticky);
    // Re-measure when the headline / text size changes (fonts loading, wrapping)
    if (contentRef.current) ro.observe(contentRef.current);
    return () => ro.disconnect();
  }, [layout]);

  /* ---------------------------------------------------------
   * BACKGROUND: noise + soft red glow, drifting up as soon as
   * the visitor scrolls (while the content is still pinned).
   * The noise layer loops every tile, so it never runs out.
   * --------------------------------------------------------- */
  const noiseY = useTransform(scrollY, (v) => -((v * NOISE_SPEED) % NOISE_TILE));
  const glowY = useTransform(scrollY, (v) => -v * GLOW_SPEED);

  /* ---------------------------------------------------------
   * REVEAL: 0 = hero, 1 = video full screen.
   * Animated over time once `revealed` flips (see the effect below),
   * so one scroll is enough, however slow or small.
   * --------------------------------------------------------- */
  // A plain number (no styles read it): only used to know when we're "full screen"
  const revealT = useMotionValue(0);

  /* ---------------------------------------------------------
   * CARDS: mouse parallax (desktop) + scatter on the first scroll
   * --------------------------------------------------------- */
  const reduceMotion = useReducedMotion();
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const smoothX = useSpring(mouseX, { stiffness: 50, damping: 18, mass: 0.8 });
  const smoothY = useSpring(mouseY, { stiffness: 50, damping: 18, mass: 0.8 });
  const [scattered, setScattered] = useState(false); // true = revealed (cards gone, video open)
  const scatteredRef = useRef(false);
  const [everRevealed, setEverRevealed] = useState(false); // has the card fallen at least once?

  const moveCards = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || reduceMotion || scattered) return;
    const b = e.currentTarget.getBoundingClientRect();
    mouseX.set(((e.clientX - b.left) / b.width) * 2 - 1);
    mouseY.set(((e.clientY - b.top) / b.height) * 2 - 1);
  };
  const resetCards = () => {
    mouseX.set(0);
    mouseY.set(0);
  };

  // Arrow button: jump straight to the full-screen video
  const revealFilm = () => {
    const section = sectionRef.current;
    if (!section) return;
    const top = section.getBoundingClientRect().top + window.scrollY;
    const travel = section.offsetHeight - window.innerHeight;
    window.scrollTo({ top: top + travel * (REVEAL_AT + 0.01), behavior: "smooth" });
  };

  const highlight = useTransform(() => progressIn(p.get(), HIGHLIGHT)); // 0 → 1
  const highlightWidth = useTransform(highlight, (v) => `${v * 100}%`);

  /* ---------------------------------------------------------
   * PLAYBACK
   * --------------------------------------------------------- */
  const canPlaySound = () =>
    typeof navigator === "undefined" || !("userActivation" in navigator)
      ? true
      : navigator.userActivation.hasBeenActive;

  const playVideo = (withSound: boolean) => {
    const video = videoRef.current;
    if (!video) return;
    // Put the file back if stopVideo() unloaded it
    if (releasedRef.current && srcRef.current) {
      releasedRef.current = false;
      video.src = srcRef.current;
    }

    video.muted = !withSound;
    if (withSound) video.volume = 1;
    setMuted(!withSound);

    void video.play().catch((err: unknown) => {
      if (err instanceof DOMException && err.name === "AbortError") return;
      video.muted = true;
      setMuted(true);
      if (withSound) setSoundBlocked(true);
      void video.play().catch(() => {});
    });
  };

  /* Off screen: pause AND unload the file. On Android, a video that has
     played with sound leaves a player in the notification bar until the
     page lets go of it; unloading removes that player. It reloads (from
     the browser cache) as soon as the showreel is back on screen. */
  const stopVideo = () => {
    const video = videoRef.current;
    if (!video) return;
    video.pause();
    video.muted = true;
    setMuted(true);
    // Phones / tablets only: on a computer the reload made scrolling back up to the showreel stutter
    if (!releasedRef.current && video.currentSrc && window.matchMedia("(pointer: coarse)").matches) {
      releasedRef.current = true;
      video.removeAttribute("src");
      video.load();
    }
  };

  const syncPlayback = () => {
    const zone = zoneRef.current;

    if (!inViewRef.current || zone === "past") {
      stopVideo();
      return;
    }

    if (zone === "full") {
      if (userPausedRef.current) return;
      const allowed = canPlaySound();
      setSoundBlocked(!userMutedRef.current && !allowed);
      playVideo(!userMutedRef.current && allowed);
      return;
    }

    setSoundBlocked(false);
    // Hero at rest: keep the video paused (poster only) so it doesn't eat the GPU.
    // It starts (muted) the moment the reveal begins.
    if (!scatteredRef.current) {
      videoRef.current?.pause();
      return;
    }
    playVideo(false);
  };

  /* Which state are we in? Reads both the scroll and the reveal. */
  const updateZones = () => {
    const prog = p.get();
    const r = revealT.get();

    const on = r >= 0.9 && prog < STOP_AT;
    setControlsOn((prev) => (prev === on ? prev : on));

    // navbar hides while the video is (nearly) full screen
    const full = r >= 0.6 && prog < 1;
    if (full !== fullscreenRef.current) {
      fullscreenRef.current = full;
      onFullscreenChange?.(full);
    }

    const zone = prog >= STOP_AT ? "past" : r >= 0.8 ? "full" : "preview";
    if (zone !== zoneRef.current) {
      zoneRef.current = zone;
      setIsFull(zone === "full");
      if (zone !== "full") userPausedRef.current = false;
      syncPlayback();
    }
  };

  useMotionValueEvent(p, "change", (prog) => {
    // One scroll opens everything; it only closes again at the very top
    const was = scatteredRef.current;
    const next = was ? prog > BACK_AT : prog >= REVEAL_AT;
    if (next !== was) {
      scatteredRef.current = next;
      setScattered(next);
      if (next) {
        setEverRevealed(true);
        resetCards(); // card falls from a clean, centred pose
      }
      syncPlayback();
    }
    updateZones();
  });
  useMotionValueEvent(revealT, "change", updateZones);

  // Play the reveal forwards / backwards when the state flips
  useEffect(() => {
    // revealT only tracks *progress* (for sound / navbar / controls); styles use CSS transitions
    const controls = animate(revealT, scattered ? 1 : 0, {
      duration: reduceMotion ? 0 : scattered ? REVEAL_IN : GROW_OUT,
      ease: REVEAL_EASE,
    });
    return () => controls.stop();
  }, [scattered, reduceMotion, revealT]);

  useEffect(() => {
    const sticky = stickyRef.current;
    if (!sticky) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        const inView = !!entry && entry.intersectionRatio > 0.15;
        if (inView === inViewRef.current) return;
        inViewRef.current = inView;
        syncPlayback();
      },
      { threshold: [0, 0.15, 0.5] },
    );
    observer.observe(sticky);

    return () => {
      observer.disconnect();
      if (fullscreenRef.current) onFullscreenChange?.(false);
    };
    // syncPlayback only reads refs
  }, [onFullscreenChange]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- Tap / click on the video ---------- */
  const onVideoTap = () => {
    const video = videoRef.current;
    if (!video || zoneRef.current !== "full") return;

    if (video.muted && !userMutedRef.current) {
      userPausedRef.current = false;
      setSoundBlocked(false);
      playVideo(true);
      setFlash({ id: ++flashIdRef.current, playing: true });
      return;
    }
    togglePlay();
  };

  /* ---------- Play / pause (Space bar) ---------- */
  const togglePlay = () => {
    const video = videoRef.current;
    if (!video || zoneRef.current !== "full") return;

    if (!video.paused && video.muted && !userMutedRef.current) {
      setSoundBlocked(false);
      playVideo(true);
      setFlash({ id: ++flashIdRef.current, playing: true });
      return;
    }

    if (video.paused) {
      userPausedRef.current = false;
      setSoundBlocked(false);
      playVideo(!userMutedRef.current);
      setFlash({ id: ++flashIdRef.current, playing: true });
    } else {
      userPausedRef.current = true;
      video.pause();
      setFlash({ id: ++flashIdRef.current, playing: false });
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Space" && e.key !== " ") return;
      if (zoneRef.current !== "full" || !inViewRef.current) return;

      const el = e.target as HTMLElement | null;
      if (el?.closest("input, textarea, select, button, a, [contenteditable='true']")) return;

      e.preventDefault();
      if (!e.repeat) togglePlay();
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  useEffect(() => {
    if (!flash) return;
    const t = window.setTimeout(() => setFlash(null), 700);
    return () => window.clearTimeout(t);
  }, [flash]);

  /* ---------- Sound unlock on first click / tap / key ---------- */
  useEffect(() => {
    if (!soundBlocked) return;

    const unlock = (e: Event) => {
      if (e instanceof KeyboardEvent && (e.code === "Space" || e.key === " ")) return;
      const target = e.target as Node | null;
      if (e.type === "pointerdown" && target && stickyRef.current?.contains(target)) return;
      if (zoneRef.current !== "full" || userMutedRef.current) return;

      setSoundBlocked(false);
      userPausedRef.current = false;
      playVideo(true);
    };

    window.addEventListener("pointerdown", unlock, true);
    window.addEventListener("keydown", unlock, true);
    return () => {
      window.removeEventListener("pointerdown", unlock, true);
      window.removeEventListener("keydown", unlock, true);
    };
  });

  function toggleSound() {
    const video = videoRef.current;
    if (!video) return;
    const nextMuted = !video.muted;
    userMutedRef.current = nextMuted;
    setSoundBlocked(false);
    video.muted = nextMuted;
    if (!nextMuted) video.volume = 1;
    setMuted(nextMuted);
    if (!nextMuted && video.paused && zoneRef.current === "full") {
      userPausedRef.current = false;
      void video.play().catch(() => {});
    }
  }

  const portrait = layoutState?.portrait ?? false;
  // Wait for the first measure so phones never download the desktop file
  const src = !layoutState ? undefined : portrait && mobileVideoSrc ? mobileVideoSrc : videoSrc;
  const poster = portrait && mobilePosterSrc ? mobilePosterSrc : posterSrc;
  useEffect(() => {
    srcRef.current = src;
    releasedRef.current = false;
  }, [src]);

  // Entrance animation helper
  const enter = (delay: number, from: { y?: number | string; scale?: number } = { y: 40 }) => ({
    initial: { opacity: 0, ...from },
    animate: ready ? { opacity: 1, y: 0, scale: 1 } : undefined,
    transition: { duration: 1.1, ease: EASE_OUT, delay },
  });

  /* ---- Where the breaking card lands (lying flat), and the matching video pose ----
     The video layer is full-screen, scaled / moved to sit exactly on the landed card. */
  const breakCard = HERO_CARDS.find((c) => c.breaks);
  const L = layoutState;
  const landing = (() => {
    if (!L || !L.card || !breakCard) return null;
    const { W, H, card } = L;
    // lying horizontal: on screen it is card.h wide and card.w tall
    const x = card.x + (W / 2 - card.x) * LANDING.toCentre;
    const y = H - H * LANDING.bottom - card.w / 2;
    return {
      fx: x - card.x, // offset from where it hangs
      fy: y - card.y,
      fr: 90 - breakCard.tilt, // ends exactly horizontal (tilt is added by the inner layer)
      x,
      y,
      floorY: y + card.w / 2, // the "floor" line, for the impact glow
      width: card.h, // its on-screen width when flat
      ...videoInCard(W, H, x, y, card.h, card.w),
    };
  })();
  const cardPose = landing?.video ?? "translate3d(0,0,0) rotate(0deg) scale(0.2)";
  const cardClip = landing?.clip ?? FULL_CLIP;
  const fullPose = "translate3d(0px,0px,0) rotate(0deg) scale(1)";

  const videoWrapStyle: CSSProperties = scattered
    ? {
        transform: fullPose,
        clipPath: FULL_CLIP,
        opacity: 1,
        transition: `transform ${GROW_IN}s ${REVEAL_CSS_EASE} ${GROW_DELAY}s, clip-path ${GROW_IN}s ${REVEAL_CSS_EASE} ${GROW_DELAY}s, opacity 0.22s ease ${GROW_DELAY}s`,
      }
    : {
        transform: cardPose,
        clipPath: cardClip,
        opacity: 0,
        transition: `transform ${GROW_OUT}s ${REVEAL_CSS_EASE}, clip-path ${GROW_OUT}s ${REVEAL_CSS_EASE}, opacity 0.2s ease ${GROW_OUT - 0.08}s`,
      };

  // Caption shade, hints and sound button fade in near the end of the reveal
  const overlayStyle: CSSProperties = {
    opacity: scattered ? 1 : 0,
    transition: scattered ? `opacity 0.6s ease ${GROW_DELAY + GROW_IN * 0.75}s` : "opacity 0.3s ease",
  };

  /* ---------------------------------------------------------
   * RENDER
   * --------------------------------------------------------- */
  return (
    <section
      ref={sectionRef}
      id="home"
      aria-labelledby="hero-title"
      className="relative h-[400vh] bg-[#0B0A0A] md:h-[300vh]"
    >
      <div
        ref={stickyRef}
        onPointerMove={moveCards}
        onPointerLeave={resetCards}
        className="sticky top-0 h-svh w-full select-none overflow-hidden supports-[height:100dvh]:h-dvh"
      >
        {/* ---------- NOISE BACKGROUND (drifts with scroll) ---------- */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden bg-[#0B0A0A]" aria-hidden>
          {/* Soft red light, like the coloured haze on thinkcompany.com */}
          {/* (soft radial gradients: same look as big blurred blobs, but free to draw) */}
          <motion.div
            style={{
              y: glowY,
              background:
                "radial-gradient(40vw 40vh at 20% 30%, rgba(225,0,15,0.10), transparent 70%), radial-gradient(34vw 32vh at 88% 12%, rgba(94,0,6,0.30), transparent 70%), radial-gradient(36vw 34vh at 55% 62%, rgba(225,0,15,0.07), transparent 70%)",
            }}
            className="absolute inset-x-0 top-0 h-[180%] will-change-transform"
          />
          {/* Noise grain on top of the haze (same texture as the rest of the site) */}
          <motion.div
            style={{ y: noiseY, backgroundColor: "transparent" }}
            className="bg-grain absolute inset-x-0 top-0 h-[calc(100%+160px)] opacity-90 will-change-transform"
          />
          {/* Vignette: darker edges, like a cinema screen */}
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_35%,rgba(5,4,4,0.72)_100%)]" />
        </div>

        {/* ---------- HANGING CARDS (behind the headline) ---------- */}
        <style>{HERO_KEYFRAMES}</style>

        {/* Impact glow where the card hits the floor */}
        {landing && (
          <span
            aria-hidden
            className="pointer-events-none absolute z-[3] block rounded-[50%]"
            style={{
              left: landing.x,
              top: landing.floorY,
              width: landing.width * 1.6,
              height: landing.width * 0.32,
              background: "radial-gradient(closest-side, rgba(225,0,15,0.55), rgba(225,0,15,0.18) 55%, transparent)",
              opacity: 0,
              animation: scattered ? `onset-impact 0.9s cubic-bezier(0.2,0.7,0.3,1) ${LAND_AT}s both` : "none",
            }}
          />
        )}
        <div className="pointer-events-none absolute inset-0 z-[4]" aria-hidden>
          {HERO_CARDS.map((card, i) => (
            <LanyardCard
              key={card.title}
              ref={card.breaks ? breakCardRef : undefined}
              card={card}
              fall={card.breaks ? landing : null}
              everRevealed={everRevealed}
              photo={card.src}
              index={i}
              ready={ready}
              scattered={scattered}
              mouseX={smoothX}
              mouseY={smoothY}
              still={!!reduceMotion}
            />
          ))}
        </div>

        {/* ---------- HEADLINE BLOCK (centred) ---------- */}
        <div
          style={{
            opacity: scattered ? 0 : 1,
            transform: scattered ? "translate3d(0,-8vh,0) scale(0.96)" : "none",
            transition: scattered
              ? "opacity 0.5s ease, transform 0.9s cubic-bezier(0.65,0,0.35,1)"
              : `opacity 0.7s ease ${GROW_OUT * 0.75}s, transform 0.9s cubic-bezier(0.22,1,0.36,1) ${GROW_OUT * 0.65}s`,
          }}
          className={`absolute inset-0 z-[5] flex flex-col items-center justify-center px-6 pb-[4svh] pt-20 text-center will-change-transform md:pb-[8svh] md:pt-0 ${
            scattered ? "pointer-events-none" : ""
          }`}
        >
          <div ref={contentRef} className="flex w-full flex-col items-center">
            {/* Simple, clean Cabinet Grotesk: medium weight, tight tracking,
                only "expensive." keeps the red serif italic accent */}
            <h1
              id="hero-title"
              style={{ fontFamily: "var(--font-cabinet), system-ui, sans-serif", fontWeight: 500, letterSpacing: "-0.045em" }}
              className="text-[clamp(2.5rem,11.5vw,3.5rem)] leading-[0.92] md:text-[min(5.6vw,11.5svh)]"
            >
              <span className="block overflow-hidden pb-[0.06em]">
                <motion.span className="block text-[#EDE6DA]" {...enter(0.15, { y: "105%" })}>
                  {/* White: bold "W", light "e make", heavy "stories" */}
                  <span className="font-bold text-white">W</span>
                  <span className="font-normal text-white">e make</span>{" "}
                  <span className="font-bold text-white">stories</span>
                </motion.span>
              </span>
              <span className="block overflow-hidden pb-[0.1em]">
                <motion.span className="block text-[#EDE6DA]" {...enter(0.28, { y: "105%" })}>
                  <LookWord />{" "}
                  <span className="serif-em tracking-[-0.02em]">{HEADLINE.line2Em}</span>
                </motion.span>
              </span>
            </h1>

            <motion.p
              {...enter(0.5, { y: 24 })}
              className="mt-5 max-w-[22rem] font-sans text-[14px] leading-relaxed text-[#F5F2ED] sm:max-w-[38rem] sm:text-[16px] md:mt-7 md:text-[clamp(1rem,1.05vw,1.2rem)]"
            >
              {SUBTEXT}
            </motion.p>

            {/* "Start a project" button: a red line runs around the border */}
            <motion.div {...enter(0.7, { y: 24 })} className="mt-7 md:mt-10">
              <a
                href="#contact"
                onMouseEnter={playHoverSound}
                onClick={playShutterSound}
                className="group relative inline-flex items-center rounded-full bg-white/[0.04] px-8 py-4 font-sans text-sm text-white/90 shadow-[0_0_40px_-12px_rgba(225,0,15,0.55)] backdrop-blur-sm transition-colors hover:bg-white/[0.08] hover:text-white md:px-14 md:py-5 md:text-lg"
              >
                {/* Border ring: faint base line + the running red line, masked to the border only */}
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-0 overflow-hidden rounded-full p-[1.5px]"
                  style={{
                    WebkitMask: "linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)",
                    WebkitMaskComposite: "xor",
                    maskComposite: "exclude",
                  }}
                >
                  <span className="absolute inset-0 rounded-full bg-white/[0.12]" />
                  <motion.span
                    className="absolute left-1/2 top-1/2 aspect-square w-[160%] -translate-x-1/2 -translate-y-1/2"
                    style={{
                      background:
                        "conic-gradient(from 0deg, transparent 0deg, transparent 230deg, rgba(225,0,15,0.15) 270deg, #E1000F 335deg, #ff5a5f 352deg, transparent 360deg)",
                    }}
                    animate={{ rotate: 360 }}
                    transition={{ duration: 3.2, repeat: Infinity, ease: "linear" }}
                  />
                </span>
                <span className="relative">Start a project</span>
              </a>
            </motion.div>

            {/* Services line */}
            <motion.p
              {...enter(0.85, { y: 16 })}
              className="mt-6 flex items-center justify-center gap-2.5 font-mono text-[8px] uppercase tracking-[0.16em] text-white/60 sm:text-[10px] md:mt-8 md:gap-3.5 md:text-[11px]"
            >
              {/* {SERVICES.map((s, i) => (
                <span key={s} className="flex items-center gap-2.5 md:gap-3.5">
                  {i > 0 && <span className="text-[#E1000F]">/</span>}
                  {s}
                </span>
              ))} */}
            </motion.p>
          </div>
        </div>

        {/* ---------- BOTTOM BAR ---------- */}
        <div
          style={{ opacity: scattered ? 0 : 1, transition: `opacity 0.4s ease ${scattered ? "0s" : `${GROW_OUT + 0.3}s`}` }}
          className={`absolute inset-x-5 bottom-[calc(1.25rem+env(safe-area-inset-bottom))] z-[6] flex items-center justify-center font-mono text-[8px] uppercase tracking-[0.16em] text-white/55 md:inset-x-[60px] md:bottom-9 md:text-[10px] md:tracking-[0.2em] ${
            scattered ? "pointer-events-none" : ""
          }`}
        >
          {/* <motion.span {...enter(1, { y: 12 })} className="hidden md:inline">
            From shoot, to grade, to screen.
          </motion.span> */}
          <motion.button
            {...enter(1.05, { y: 12 })}
            type="button"
            onClick={revealFilm}
            onMouseEnter={playHoverSound}
            aria-label="Play the showreel"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 text-white transition-colors hover:border-[#E1000F]"
          >
            <ArrowDown size={17} />
          </motion.button>
          {/* <motion.span {...enter(1.1, { y: 12 })} className="hidden md:inline">
            Scroll to enter the showcase.
          </motion.span> */}
        </div>

        {/* ---------- GROWING VIDEO CARD ---------- */}
        <div className="pointer-events-none absolute inset-0 z-10">
          <div
            style={videoWrapStyle}
            className={`absolute inset-0 overflow-hidden bg-black will-change-transform ${scattered ? "pointer-events-auto" : ""}`}
          >
            <video
              ref={videoRef}
              style={{
                transform: scattered ? "scale(1)" : "scale(1.18)",
                transition: `transform ${scattered ? GROW_IN + 0.5 : GROW_OUT}s cubic-bezier(0.22,1,0.36,1) ${scattered ? GROW_DELAY : 0}s`,
              }}
              src={src}
              poster={poster}
              muted={muted}
              loop
              playsInline
              preload="metadata"
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onClick={onVideoTap}
              className={`block h-full w-full object-cover will-change-transform ${controlsOn ? "cursor-pointer" : ""}`}
              aria-label="Onset Production showreel"
            />
          </div>
        </div>

        {/* ---------- Shade so the caption reads over the video ---------- */}
        <div
          style={overlayStyle}
          className="pointer-events-none absolute inset-0 z-20 bg-gradient-to-t from-black/75 via-black/0 to-black/25"
        />

        {/* ---------- CAPTION (rises, then highlights with scroll) ---------- */}
        <div className="pointer-events-none absolute inset-x-0 bottom-[calc(2.25rem+env(safe-area-inset-bottom))] z-30 overflow-hidden px-6 md:bottom-12">
          <div
            style={{
              transform: scattered ? "translate3d(0,0,0)" : "translate3d(0,100%,0)",
              transition: scattered
                ? `transform 0.9s cubic-bezier(0.22,1,0.36,1) ${GROW_DELAY + GROW_IN * 0.7}s`
                : "transform 0.4s ease",
            }}
            className="flex flex-col items-center will-change-transform"
          >
            <p className="mb-3 font-serif text-xs tracking-[0.08em] text-neutral-300 md:mb-4 md:text-base">
              <em className="italic">the</em> ESSENCE <em className="italic">of</em> ONSET
            </p>
            <HighlightCaption progress={highlight} />
            {/* Progress line: the page only moves on once this is full */}
            <div className="mt-4 h-[2px] w-[min(70vw,520px)] overflow-hidden rounded-full bg-white/15 md:mt-5">
              <motion.div style={{ width: highlightWidth }} className="h-full bg-[#E1000F]" />
            </div>
          </div>
        </div>

        {/* ---------- TAP HINT (phones / tablets) ---------- */}
        <p
          style={overlayStyle}
          className="pointer-events-none absolute inset-x-0 bottom-[calc(0.6rem+env(safe-area-inset-bottom))] z-30 text-center font-mono text-[10px] uppercase tracking-[0.22em] text-white/50 md:hidden"
          aria-hidden
        >
          {muted ? "Tap video for sound" : playing ? "Tap video to pause" : "Tap video to play"}
        </p>

        {/* ---------- "CLICK FOR SOUND" PROMPT ---------- */}
        <AnimatePresence>
          {soundBlocked && isFull && (
            <motion.button
              type="button"
              onClick={onVideoTap}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ duration: 0.3 }}
              className="absolute left-1/2 top-1/2 z-40 flex -translate-x-1/2 -translate-y-1/2 items-center gap-3 rounded-full border border-white/20 bg-black/60 px-5 py-3 text-sm text-white backdrop-blur-md md:px-6 md:text-base"
            >
              <span className="relative flex h-8 w-8 items-center justify-center rounded-full bg-[#E1000F]">
                <span className="absolute inset-0 animate-ping rounded-full bg-[#E1000F]/60" />
                <Volume2 size={16} className="relative" />
              </span>
              <span className="font-mono text-[11px] uppercase tracking-[0.2em] md:text-xs">
                <span className="md:hidden">Tap for sound</span>
                <span className="hidden md:inline">Click anywhere for sound</span>
              </span>
            </motion.button>
          )}
        </AnimatePresence>

        {/* ---------- PLAY / PAUSE FLASH ---------- */}
        <AnimatePresence>
          {flash && (
            <motion.div
              key={flash.id}
              initial={{ opacity: 0, scale: 0.7 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 1.3 }}
              transition={{ duration: 0.25 }}
              className="pointer-events-none absolute left-1/2 top-1/2 z-40 -ml-9 -mt-9 flex h-[72px] w-[72px] items-center justify-center rounded-full border border-white/25 bg-black/55 backdrop-blur-sm"
            >
              {flash.playing ? (
                <Play size={28} fill="white" className="ml-1 text-white" />
              ) : (
                <Pause size={28} fill="white" className="text-white" />
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* ---------- SPACE HINT (desktop) ---------- */}
        <p
          style={overlayStyle}
          className="pointer-events-none absolute left-1/2 top-6 z-30 hidden -translate-x-1/2 items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-white/60 md:top-9 md:flex"
          aria-hidden
        >
          <kbd className="rounded border border-white/25 px-1.5 py-0.5 font-mono text-[10px] text-white/80">Space</kbd>
          {playing ? "to pause" : "to play"}
        </p>

        {/* ---------- SOUND BUTTON ---------- */}
        <button
          type="button"
          onClick={toggleSound}
          style={overlayStyle}
          tabIndex={controlsOn ? 0 : -1}
          aria-hidden={!controlsOn}
          className={`absolute right-4 top-[calc(1rem+env(safe-area-inset-top))] z-30 flex items-center gap-2 rounded-full border border-white/15 bg-black/60 px-4 py-2 text-xs text-white backdrop-blur-sm transition-colors hover:bg-black/85 md:right-8 md:top-8 md:text-sm ${
            controlsOn ? "pointer-events-auto" : "pointer-events-none"
          }`}
          aria-label={muted ? "Turn showreel sound on" : "Mute showreel"}
        >
          {muted && controlsOn && (
            <span className="absolute inset-0 -z-10 animate-ping rounded-full border border-[#E1000F]/60" />
          )}
          {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
          {muted ? "Tap for sound" : "Sound on"}
        </button>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------
 * One hanging "production pass": lanyard strap + photo + caption.
 * Layers (outside → in):
 *   position  → where it hangs (CSS vars, phone + desktop values)
 *   scatter   → drops in on load, flies off on the first scroll
 *   parallax  → follows the mouse a little (desktop)
 *   swing     → slow idle sway from the strap
 * Sizes inside use cqw (% of the card width) so text scales with the card.
 * --------------------------------------------------------- */
const SCATTER_EASE: [number, number, number, number] = [0.65, 0, 0.2, 1];

type LanyardCardProps = {
  card: HeroCard;
  /** landing offset + angle (breaking card only) */
  fall: { fx: number; fy: number; fr: number } | null;
  /** has the reveal happened at least once (so a re-hang can play) */
  everRevealed: boolean;
  photo: string;
  index: number;
  ready: boolean;
  scattered: boolean;
  mouseX: MotionValue<number>;
  mouseY: MotionValue<number>;
  still: boolean;
};

// Strap colours (top piece fades in from nothing, lower stub stays on the card)
const STRAP_TOP = "linear-gradient(to bottom, transparent, #E87E7F 53%, #E3252F)";
const STRAP_STUB = "linear-gradient(to bottom, #E3252F, #E1000F 47%, #97050F)";
// Torn edges (a static clip-path, never animated)
const TEAR_BOTTOM = "polygon(0 0,100% 0,100% 92%,82% 100%,64% 93%,46% 100%,28% 92%,12% 100%,0 94%)";
const TEAR_TOP = "polygon(0 8%,14% 0,30% 9%,48% 0,66% 8%,84% 0,100% 7%,100% 100%,0 100%)";

const LanyardCard = forwardRef<HTMLDivElement, LanyardCardProps>(function LanyardCard(
  { card, fall, everRevealed, photo, index, ready, scattered, mouseX, mouseY, still },
  ref,
) {
  // Wait one frame after mounting so the drop-in transition has a start point
  const [mounted, setMounted] = useState(false);
  const [entered, setEntered] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const x = useTransform(mouseX, (v) => v * card.depth);
  const y = useTransform(mouseY, (v) => v * card.depth * 0.7);
  const rotate = useTransform(mouseX, (v) => card.tilt + v * 2);
  const rotateY = useTransform(mouseX, (v) => v * -8);

  const show = mounted && ready;
  const rest = card.opacity ?? 1;
  const enterDelay = entered ? 0 : 0.2 + index * 0.08;

  /* ---- Outer motion: drop-in, scatter / break, re-hang (CSS = GPU) ---- */
  let transform: string;
  let opacity: number;
  let transition: string;

  if (!show) {
    transform = "translate3d(0,-70vh,0) rotate(0deg)";
    opacity = 0;
    transition = "none";
  } else if (card.breaks) {
    // The fall itself is a keyframe animation on the inner "drop" layer (below);
    // this layer only handles the first drop-in and hiding under the video.
    transform = "translate3d(0,0,0) rotate(0deg)";
    if (scattered) {
      opacity = 0;
      transition = `opacity 0.2s ease ${GROW_DELAY + 0.12}s`;
    } else {
      opacity = rest;
      transition = entered
        ? `opacity 0.12s ease ${GROW_OUT - 0.12}s`
        : `transform 1.4s cubic-bezier(${EASE_OUT.join(",")}) ${enterDelay}s, opacity 0.8s ease ${enterDelay}s`;
    }
  } else if (scattered) {
    transform = `translate3d(${card.scatter.x},${card.scatter.y},0) rotate(${card.scatter.rotate}deg)`;
    opacity = 0;
    transition = `transform 1.25s cubic-bezier(${SCATTER_EASE.join(",")}) 0.06s, opacity 0.85s ease-out 0.06s`;
  } else {
    transform = "translate3d(0,0,0) rotate(0deg)";
    opacity = rest;
    transition = `transform ${entered ? 1.1 : 1.4}s cubic-bezier(${EASE_OUT.join(",")}) ${entered ? 0.35 : enterDelay}s, opacity 0.8s ease ${entered ? 0.35 : enterDelay}s`;
  }

  /* ---- Strap: the top piece snaps up and away, comes back on re-hang ---- */
  const snapped = card.breaks && scattered;
  const strapTopStyle: CSSProperties = {
    top: "-30cqw",
    width: "13.5cqw",
    height: "31cqw",
    background: STRAP_TOP,
    clipPath: card.breaks ? TEAR_BOTTOM : undefined,
    transformOrigin: "50% 0",
    transform: snapped ? "translate3d(0,-38%,0) rotate(-22deg) scaleY(0.7)" : "translate3d(0,0,0) rotate(0deg) scaleY(1)",
    opacity: snapped ? 0 : 1,
    transition: snapped
      ? "transform 0.42s cubic-bezier(0.2,0.9,0.3,1), opacity 0.35s ease 0.05s"
      : `transform 0.55s ${REHANG_EASE} ${GROW_OUT + REHANG * 0.5}s, opacity 0.2s ease ${GROW_OUT + REHANG * 0.5}s`,
  };
  const strapStubStyle: CSSProperties = {
    top: "0.5cqw",
    width: "13.5cqw",
    height: "11.5cqw",
    background: STRAP_STUB,
    clipPath: card.breaks ? TEAR_TOP : undefined,
    transformOrigin: "50% 100%",
    // the loose end flicks when it snaps
    transform: snapped ? "rotate(18deg)" : "rotate(0deg)",
    transition: snapped ? "transform 0.3s cubic-bezier(0.3,1.6,0.5,1)" : `transform 0.5s ease ${GROW_OUT + REHANG * 0.5}s`,
  };

  /* ---- Drop layer (breaking card only): fall → land → bounce, or lift → re-hang ---- */
  const dropStyle: CSSProperties | undefined =
    card.breaks && fall
      ? ({
          "--fx": `${fall.fx}px`,
          "--fy": `${fall.fy}px`,
          "--fr": `${fall.fr}deg`,
          transformOrigin: "50% 50%",
          animation: scattered
            ? `onset-fall ${FALL}s linear both`
            : everRevealed
              ? `onset-rehang ${REHANG}s linear ${GROW_OUT}s both`
              : "none",
        } as CSSProperties)
      : undefined;

  const vars = {
    "--l": card.left,
    "--t": card.top,
    "--w": card.width,
    "--ml": card.mobile?.left ?? card.left,
    "--mt": card.mobile?.top ?? card.top,
    "--mw": card.mobile?.width ?? card.width,
    zIndex: card.breaks ? 6 : card.z,
    perspective: 1000,
  } as CSSProperties;

  return (
    <div
      ref={ref}
      style={vars}
      className={`absolute left-[var(--ml)] top-[var(--mt)] w-[var(--mw)] -translate-x-1/2 -translate-y-1/2 md:left-[var(--l)] md:top-[var(--t)] md:w-[var(--w)] ${
        !card.mobile ? "hidden md:block" : card.tallOnly ? "max-md:[@media(max-height:699px)]:hidden" : ""
      }`}
    >
      <div
        style={{ transform, opacity, transition }}
        onTransitionEnd={(e) => {
          if (e.target === e.currentTarget && e.propertyName === "transform" && show && !scattered && !entered) {
            setEntered(true);
          }
        }}
        className="will-change-transform"
      >
        <div style={dropStyle} className="will-change-transform">
          <motion.div style={still ? { rotate: card.tilt } : { x, y, rotate, rotateY }} className="will-change-transform">
            <div
              style={{
                transformOrigin: "50% 0",
                animation: still ? undefined : `onset-swing ${5 + index * 0.7}s ease-in-out infinite`,
              }}
              className="relative will-change-transform [container-type:inline-size]"
            >
              {/* Lanyard strap: top piece (snaps off) + stub (stays on the card) */}
              <span className="absolute left-1/2 z-[3] -translate-x-1/2" style={{ top: 0, width: 0, height: 0 }}>
                <span className="absolute left-1/2 -translate-x-1/2 will-change-transform" style={strapTopStyle} />
              </span>
              <span
                className="absolute left-1/2 z-[3] -ml-[6.75cqw] shadow-[3px_5px_10px_rgba(0,0,0,0.4)]"
                style={strapStubStyle}
              />

              {/* The pass */}
              <div className="relative aspect-[320/490] overflow-hidden rounded-[5.8cqw] border border-white/[0.12] bg-[#1E1918] shadow-[0_28px_55px_-20px_#000]">
                <span
                  className="absolute left-[42%] z-[4] w-[16%] rounded-full bg-[#EDE6DA]"
                  style={{ top: "9cqw", height: "2.1cqw" }}
                />
                <div className="absolute inset-x-0 top-0 h-[73%]">
                  <Image
                    src={photo}
                    alt=""
                    fill
                    sizes="(max-width: 768px) 100px, 12vw"
                    priority={index < 3}
                    draggable={false}
                    className="object-cover [filter:saturate(.65)_contrast(1.1)]"
                  />
                  {card.breaks && (
                    // little "play" hint: this card is the film
                    <span className="absolute bottom-[5cqw] right-[5cqw] flex h-[12cqw] w-[12cqw] items-center justify-center rounded-full bg-[#E1000F] text-white shadow-[0_0_14px_rgba(225,0,15,0.6)]">
                      <Play style={{ width: "5.5cqw", height: "5.5cqw", marginLeft: "0.6cqw" }} fill="currentColor" />
                    </span>
                  )}
                </div>
                {/* Caption: just the title, filling the space under the photo */}
                <div
                  className="absolute inset-x-0 bottom-0 top-[73%] flex items-center bg-[linear-gradient(125deg,#2A1B1A,#1E1918)]"
                  style={{ padding: "0 6.8cqw" }}
                >
                  <p
                    className="font-display text-[#EDE6DA]"
                    style={{ fontSize: "9cqw", lineHeight: 1.12, margin: 0 }}
                  >
                    {card.title}
                  </p>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </div>
  );
});

/* ---------------------------------------------------------
 * Caption that lights up letter by letter as `progress`
 * goes 0 → 1. Dim letters at 22%, lit letters at 100%.
 * The last step ("SCREEN.") lights up red.
 * --------------------------------------------------------- */
const CAPTION_CHARS = (() => {
  const out: { ch: string; red: boolean; italic: boolean }[] = [];
  STEPS.forEach((s, si) => {
    const last = si === STEPS.length - 1;
    for (const ch of s.lead) out.push({ ch, red: false, italic: true });
    out.push({ ch: " ", red: false, italic: false });
    for (const ch of s.word) out.push({ ch, red: last, italic: false });
    if (!last) out.push({ ch: " ", red: false, italic: false });
  });
  return out;
})();

// Group letters back into words so lines only break between words
const CAPTION_WORDS = (() => {
  const words: { chars: (typeof CAPTION_CHARS)[number][]; start: number }[] = [];
  let current: (typeof CAPTION_CHARS)[number][] = [];
  let start = 0;
  CAPTION_CHARS.forEach((c, i) => {
    if (c.ch === " ") {
      if (current.length) words.push({ chars: current, start });
      current = [];
    } else {
      if (!current.length) start = i;
      current.push(c);
    }
  });
  if (current.length) words.push({ chars: current, start });
  return words;
})();

function HighlightCaption({ progress }: { progress: MotionValue<number> }) {
  const total = CAPTION_CHARS.length;
  return (
    <p className="text-center font-serif text-[clamp(1.6rem,4.4vw,3.9rem)] leading-tight text-white">
      <span className="sr-only">{STEPS.map((s) => `${s.lead} ${s.word}`).join(" ")}</span>
      <span aria-hidden>
        {CAPTION_WORDS.map((w, wi) => (
          <span key={wi} className="inline-block whitespace-nowrap">
            {w.chars.map((c, ci) => (
              <CaptionChar key={ci} index={w.start + ci} total={total} progress={progress} {...c} />
            ))}
            {wi < CAPTION_WORDS.length - 1 ? "\u00A0" : ""}
          </span>
        ))}
      </span>
    </p>
  );
}

function CaptionChar({
  ch,
  red,
  italic,
  index,
  total,
  progress,
}: {
  ch: string;
  red: boolean;
  italic: boolean;
  index: number;
  total: number;
  progress: MotionValue<number>;
}) {
  const opacity = useTransform(progress, (v) => lerp(0.22, 1, clamp01(v * total - index)));
  return (
    <motion.span style={{ opacity }} className={`${red ? "text-[#E1000F]" : ""} ${italic ? "italic" : ""}`}>
      {ch}
    </motion.span>
  );
}