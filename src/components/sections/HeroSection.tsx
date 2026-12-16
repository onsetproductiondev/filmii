"use client";

/* =============================================================
 * HERO + SHOWREEL REVEAL
 *
 *  1. Big two-line headline in the centre with six hanging
 *     "production pass" cards around it (lanyard + photo +
 *     caption). They follow the mouse a little and swing.
 *     Noise background that drifts with scroll.
 *  2. ONE scroll (even a tiny one) plays the whole reveal on its
 *     own: the cards fly off, the headline fades and the video
 *     opens from the centre to FULL SCREEN (time-based, not
 *     tied to how far you scrolled). Scroll back to the very
 *     top and it plays in reverse.
 *  3. Full screen: the caption rises, then highlights letter by
 *     letter as you keep scrolling: "From SHOOT, to GRADE, to SCREEN."
 *  4. Only after the line is fully highlighted does the page
 *     carry on scrolling (the section unpins).
 *
 * SOUND / PLAYBACK (same rules as before)
 *  - Card (preview): plays muted.
 *  - Near full screen: sound turns on (if the browser allows it;
 *    otherwise the first click / tap / key press turns it on).
 *  - Scroll past the section: video + sound stop.
 *  - Space bar (full screen): pause / play.
 *  - Tap / click the video: sound on if muted, else pause / play.
 *
 * CARDS: edit HERO_CARDS below (photo, title, label, position).
 *        The two small blurred cards are hidden on phones.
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
import { ArrowDown, ArrowUpRight, Pause, Play, Volume2, VolumeX } from "lucide-react";
import { useSound } from "@/components/fx/SoundProvider";
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";

/* ---------- Content (edit freely) ---------- */

// Photos used on the cards: swap for your own (local "/images/..." or Unsplash)
const PHOTOS = {
  slate: "https://images.unsplash.com/photo-1485846234645-a62644f84728?q=80&w=700&auto=format&fit=crop",
  edit: "https://images.unsplash.com/photo-1574717024653-61fd2cf4d44d?q=80&w=700&auto=format&fit=crop",
  location: "https://images.unsplash.com/photo-1492691527719-9d1e07e534b4?q=80&w=700&auto=format&fit=crop",
};

type HeroCard = {
  title: string;
  label: string;
  src: string;
  /* desktop / tablet position (centre of the card) and width */
  left: string;
  top: string;
  width: string;
  /* phones: null = hidden */
  mobile: { left: string; top: string; width: string } | null;
  tilt: number; // resting rotation (deg)
  depth: number; // how far it follows the mouse (px)
  opacity?: number;
  blur?: number; // px, for the small "far away" cards
  z: number;
  /* where it flies on the first scroll */
  scatter: { x: string; y: string; rotate: number };
};

const HERO_CARDS: HeroCard[] = [
  {
    title: "On the set", label: "DIRECTION / 01", src: PHOTOS.slate,
    left: "9%", top: "37%", width: "clamp(140px, 9.9vw, 230px)",
    mobile: { left: "13%", top: "21%", width: "92px" },
    tilt: -12, depth: 22, z: 5, scatter: { x: "-125vw", y: "-35vh", rotate: -65 },
  },
  {
    title: "Every frame matters", label: "CINEMATOGRAPHY / 02", src: PHOTOS.edit,
    left: "91%", top: "34%", width: "clamp(140px, 9.9vw, 230px)",
    mobile: { left: "88%", top: "22%", width: "92px" },
    tilt: 11, depth: -18, z: 5, scatter: { x: "90vw", y: "-35vh", rotate: 70 },
  },
  {
    title: "Made to be seen", label: "MUSIC VIDEOS / 03", src: PHOTOS.location,
    left: "22%", top: "73%", width: "clamp(118px, 8.2vw, 195px)",
    mobile: { left: "17%", top: "86%", width: "88px" },
    tilt: 8, depth: 14, z: 4, scatter: { x: "-70vw", y: "85vh", rotate: -85 },
  },
  {
    title: "Behind the vision", label: "ONSET / PRODUCTION", src: PHOTOS.slate,
    left: "31%", top: "15%", width: "clamp(70px, 5.2vw, 125px)",
    mobile: null,
    tilt: -8, depth: 8, opacity: 0.5, blur: 1.5, z: 2, scatter: { x: "-60vw", y: "-100vh", rotate: -50 },
  },
  {
    title: "A different perspective", label: "ARTISTS & BRANDS", src: PHOTOS.location,
    left: "69%", top: "14%", width: "clamp(70px, 5.1vw, 125px)",
    mobile: null,
    tilt: 9, depth: -9, opacity: 0.38, blur: 2, z: 2, scatter: { x: "60vw", y: "-100vh", rotate: 60 },
  },
  {
    title: "The tools. The craft.", label: "CINEMA GEAR / 04", src: PHOTOS.edit,
    left: "80%", top: "75%", width: "clamp(122px, 8.5vw, 200px)",
    mobile: { left: "83%", top: "87%", width: "88px" },
    tilt: -7, depth: -16, z: 4, scatter: { x: "80vw", y: "85vh", rotate: 95 },
  },
];

// const EYEBROW = "Independent vision. Cinematic impact.";
// const SERVICES = ["Direction", "Production", "Post", "Rentals"];

const HEADLINE = { line1: "We make stories", line2Lead: "look", line2Em: "expensive." };

const SUBTEXT =
  "Onset is a team of directors, cinematographers and editors who partner with artists and brands to shoot music videos, EPs and commercials — and rent out the cinema gear to make them.";

// Caption on the full-screen video. The last step lights up red.
const STEPS = [
  { lead: "From", word: "SHOOT," },
  { lead: "to", word: "GRADE," },
  { lead: "to", word: "SCREEN." },
];

/* ---------- Scroll timeline (0 → 1 across the pinned section) ---------- */

// The reveal itself is time-based (one scroll = full screen), see REVEAL_IN / REVEAL_OUT.
const HIGHLIGHT: [number, number] = [0.06, 0.84]; // caption lights up letter by letter
// 0.84 → 1: short hold on the complete line, then the page scrolls on
const STOP_AT = 0.999; // video + sound stop once the section has scrolled away

// How long the reveal takes (seconds)
const REVEAL_IN = 1.5;
const REVEAL_OUT = 1.0;
const REVEAL_EASE: [number, number, number, number] = [0.76, 0, 0.18, 1];

// The video opens from a small window in the centre of the screen
const REVEAL = {
  widthDesktop: 0.16, // 16% of screen width
  widthMobile: 0.42,
  height: 0.14, // 14% of screen height
  radius: 14, // px, at the start
};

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
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];

interface Layout {
  W: number;
  H: number;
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

  const layout = useMotionValue<Layout>({ W: 1, H: 1, mobile: false, portrait: false, ctaBottom: 0 });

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
      const next = { W, H, mobile: W < 768, portrait: W / H < 1, ctaBottom };
      layout.set(next);
      setLayoutState((prev) =>
        prev && prev.mobile === next.mobile && prev.portrait === next.portrait ? prev : next,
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
  const revealT = useMotionValue(0);
  const exitT = revealT;

  const headlineY = useTransform(() => -exitT.get() * layout.get().H * 0.12);
  const headlineOpacity = useTransform(() => 1 - clamp01(exitT.get() * 2.4));
  const headlineScale = useTransform(() => lerp(1, 0.96, exitT.get()));
  const headlineBlur = useTransform(() => `blur(${clamp01(exitT.get() * 2.4) * 10}px)`);

  /* ---------------------------------------------------------
   * CARDS: mouse parallax (desktop) + scatter on the first scroll
   * --------------------------------------------------------- */
  const reduceMotion = useReducedMotion();
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const smoothX = useSpring(mouseX, { stiffness: 50, damping: 18, mass: 0.8 });
  const smoothY = useSpring(mouseY, { stiffness: 50, damping: 18, mass: 0.8 });
  const [scattered, setScattered] = useState(false); // true = revealed (cards gone, video open)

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

  /* ---------------------------------------------------------
   * THE VIDEO CARD → FULL SCREEN (clip-path, GPU friendly)
   * --------------------------------------------------------- */
  const growT = revealT;

  const clipPath = useTransform(() => {
    const L = layout.get();
    const t = growT.get();

    const w0 = L.W * (L.mobile ? REVEAL.widthMobile : REVEAL.widthDesktop);
    const h0 = L.H * REVEAL.height;

    const w = lerp(w0, L.W, t);
    const h = lerp(h0, L.H, t);

    const side = (L.W - w) / 2;
    const vert = (L.H - h) / 2;
    const radius = lerp(REVEAL.radius, 0, t);

    return `inset(${vert}px ${side}px ${vert}px ${side}px round ${radius}px)`;
  });

  // Invisible at rest, fades in as soon as it starts to open
  const videoOpacity = useTransform(() => clamp01(growT.get() * 8));

  // Slight zoom-out inside the card while it grows
  const videoScale = useTransform(() => lerp(1.2, 1, growT.get()));

  // Caption + controls come in during the last 30% of the reveal
  const captionT = useTransform(() => easeInOut(clamp01((revealT.get() - 0.7) / 0.3)));
  const captionY_pct = useTransform(captionT, (v) => `${(1 - v) * 100}%`);
  const overlayOpacity = captionT;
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

  const stopVideo = () => {
    const video = videoRef.current;
    if (!video) return;
    video.pause();
    video.muted = true;
    setMuted(true);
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
    playVideo(false); // card plays silently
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
    setScattered((prev) => (prev ? prog > BACK_AT : prog >= REVEAL_AT));
    updateZones();
  });
  useMotionValueEvent(revealT, "change", updateZones);

  // Play the reveal forwards / backwards when the state flips
  useEffect(() => {
    const controls = animate(revealT, scattered ? 1 : 0, {
      duration: reduceMotion ? 0 : scattered ? REVEAL_IN : REVEAL_OUT,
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

  // Entrance animation helper
  const enter = (delay: number, from: { y?: number | string; scale?: number } = { y: 40 }) => ({
    initial: { opacity: 0, ...from },
    animate: ready ? { opacity: 1, y: 0, scale: 1 } : undefined,
    transition: { duration: 1.1, ease: EASE_OUT, delay },
  });

  /* ---------------------------------------------------------
   * RENDER
   * --------------------------------------------------------- */
  return (
    <section
      ref={sectionRef}
      id="home"
      aria-labelledby="hero-title"
      className="relative h-[400vh] bg-[#0B0A0A] md:h-[440vh]"
    >
      <div
        ref={stickyRef}
        onPointerMove={moveCards}
        onPointerLeave={resetCards}
        className="sticky top-0 h-svh w-full select-none overflow-hidden"
      >
        {/* ---------- NOISE BACKGROUND (drifts with scroll) ---------- */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden bg-[#0B0A0A]" aria-hidden>
          {/* Soft red light, like the coloured haze on thinkcompany.com */}
          <motion.div style={{ y: glowY }} className="absolute inset-x-0 top-0 h-[180%] will-change-transform">
            <div className="absolute -left-[15%] top-[30%] h-[70vh] w-[70vw] rounded-full bg-[#E1000F]/[0.07] blur-[120px]" />
            <div className="absolute -right-[10%] top-[5%] h-[55vh] w-[55vw] rounded-full bg-[#5E0006]/[0.18] blur-[120px]" />
            <div className="absolute left-[25%] top-[85%] h-[60vh] w-[60vw] rounded-full bg-[#E1000F]/[0.05] blur-[140px]" />
          </motion.div>
          {/* Noise grain on top of the haze (same texture as the rest of the site) */}
          <motion.div
            style={{ y: noiseY, backgroundColor: "transparent" }}
            className="bg-grain absolute inset-x-0 top-0 h-[calc(100%+160px)] opacity-90 will-change-transform"
          />
          {/* Vignette: darker edges, like a cinema screen */}
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_35%,rgba(5,4,4,0.72)_100%)]" />
        </div>

        {/* ---------- HANGING CARDS (behind the headline) ---------- */}
        <div className="pointer-events-none absolute inset-0 z-[4]" aria-hidden>
          {HERO_CARDS.map((card, i) => (
            <LanyardCard
              key={card.title}
              card={card}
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
        <motion.div
          style={{ y: headlineY, opacity: headlineOpacity, scale: headlineScale, filter: headlineBlur }}
          className={`absolute inset-0 z-[5] flex flex-col items-center justify-center px-6 pb-[4svh] pt-20 text-center will-change-transform md:pb-[8svh] md:pt-0 ${
            scattered ? "pointer-events-none" : ""
          }`}
        >
          <div ref={contentRef} className="flex w-full flex-col items-center">
            {/* Eyebrow */}
            <motion.p
              {...enter(0.05, { y: 16 })}
              className="mb-5 flex items-center justify-center gap-2.5 font-mono text-[8px] uppercase tracking-[0.22em] text-white/60 sm:text-[10px] md:mb-7 md:text-[11px] md:tracking-[0.28em]"
            >
              <span className="h-[5px] w-[5px] rounded-full bg-[#E1000F] shadow-[0_0_12px_#E1000F]" />
              {/* {EYEBROW} */}
            </motion.p>

            <h1
              id="hero-title"
              style={{ fontWeight: 700 }}
              className="font-display text-[clamp(2.5rem,11.5vw,3.5rem)] leading-[0.95] tracking-[-0.03em] md:text-[min(5.6vw,11.5svh)]"
            >
              <span className="block overflow-hidden pb-[0.06em]">
                <motion.span className="block text-[#EDE6DA]" {...enter(0.15, { y: "105%" })}>
                  {HEADLINE.line1}
                </motion.span>
              </span>
              <span className="block overflow-hidden pb-[0.1em]">
                <motion.span className="block text-[#EDE6DA]" {...enter(0.28, { y: "105%" })}>
                  {HEADLINE.line2Lead} <span className="serif-em">{HEADLINE.line2Em}</span>
                </motion.span>
              </span>
            </h1>

            <motion.p
              {...enter(0.5, { y: 24 })}
              className="mt-5 max-w-[22rem] font-sans text-[14px] leading-relaxed text-neutral-300 sm:max-w-[38rem] sm:text-[16px] md:mt-7 md:text-[clamp(1rem,1.05vw,1.2rem)]"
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
        </motion.div>

        {/* ---------- BOTTOM BAR ---------- */}
        <motion.div
          style={{ opacity: headlineOpacity }}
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
        </motion.div>

        {/* ---------- GROWING VIDEO CARD ---------- */}
        <div className="pointer-events-none absolute inset-0 z-10">
          <motion.div
            style={{ clipPath, opacity: videoOpacity }}
            className={`absolute inset-0 overflow-hidden bg-black will-change-[clip-path] ${scattered ? "pointer-events-auto" : ""}`}
          >
            <motion.video
              ref={videoRef}
              style={{ scale: videoScale }}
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
          </motion.div>
        </div>

        {/* ---------- Shade so the caption reads over the video ---------- */}
        <motion.div
          style={{ opacity: overlayOpacity }}
          className="pointer-events-none absolute inset-0 z-20 bg-gradient-to-t from-black/75 via-black/0 to-black/25"
        />

        {/* ---------- CAPTION (rises, then highlights with scroll) ---------- */}
        <div className="pointer-events-none absolute inset-x-0 bottom-[calc(2.25rem+env(safe-area-inset-bottom))] z-30 overflow-hidden px-6 md:bottom-12">
          <motion.div style={{ y: captionY_pct }} className="flex flex-col items-center will-change-transform">
            <p className="mb-3 font-serif text-xs tracking-[0.08em] text-neutral-300 md:mb-4 md:text-base">
              <em className="italic">the</em> ESSENCE <em className="italic">of</em> ONSET
            </p>
            <HighlightCaption progress={highlight} />
            {/* Progress line: the page only moves on once this is full */}
            <div className="mt-4 h-[2px] w-[min(70vw,520px)] overflow-hidden rounded-full bg-white/15 md:mt-5">
              <motion.div style={{ width: highlightWidth }} className="h-full bg-[#E1000F]" />
            </div>
          </motion.div>
        </div>

        {/* ---------- TAP HINT (phones / tablets) ---------- */}
        <motion.p
          style={{ opacity: overlayOpacity }}
          className="pointer-events-none absolute inset-x-0 bottom-[calc(0.6rem+env(safe-area-inset-bottom))] z-30 text-center font-mono text-[10px] uppercase tracking-[0.22em] text-white/50 md:hidden"
          aria-hidden
        >
          {muted ? "Tap video for sound" : playing ? "Tap video to pause" : "Tap video to play"}
        </motion.p>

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
        <motion.p
          style={{ opacity: overlayOpacity }}
          className="pointer-events-none absolute left-1/2 top-6 z-30 hidden -translate-x-1/2 items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-white/60 md:top-9 md:flex"
          aria-hidden
        >
          <kbd className="rounded border border-white/25 px-1.5 py-0.5 font-mono text-[10px] text-white/80">Space</kbd>
          {playing ? "to pause" : "to play"}
        </motion.p>

        {/* ---------- SOUND BUTTON ---------- */}
        <motion.button
          type="button"
          onClick={toggleSound}
          style={{ opacity: overlayOpacity }}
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
        </motion.button>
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

function LanyardCard({
  card,
  index,
  ready,
  scattered,
  mouseX,
  mouseY,
  still,
}: {
  card: HeroCard;
  index: number;
  ready: boolean;
  scattered: boolean;
  mouseX: MotionValue<number>;
  mouseY: MotionValue<number>;
  still: boolean;
}) {
  const [entered, setEntered] = useState(false);

  const x = useTransform(mouseX, (v) => v * card.depth);
  const y = useTransform(mouseY, (v) => v * card.depth * 0.7);
  const rotate = useTransform(mouseX, (v) => card.tilt + v * 2);
  const rotateY = useTransform(mouseX, (v) => v * -8);

  const rest = card.opacity ?? 1;
  const hidden = { x: "0vw", y: "-70vh", rotate: 0, opacity: 0 };
  const target = !ready
    ? hidden
    : scattered
      ? { ...card.scatter, opacity: 0 }
      : { x: "0vw", y: "0vh", rotate: 0, opacity: rest };

  const transition = scattered
    ? { duration: 1.25, ease: SCATTER_EASE, opacity: { duration: 0.85, ease: "easeOut" as const } }
    : { duration: entered ? 1.1 : 1.4, ease: EASE_OUT, delay: entered ? 0 : 0.2 + index * 0.08 };

  const vars = {
    "--l": card.left,
    "--t": card.top,
    "--w": card.width,
    "--ml": card.mobile?.left ?? card.left,
    "--mt": card.mobile?.top ?? card.top,
    "--mw": card.mobile?.width ?? card.width,
    zIndex: card.z,
    filter: card.blur ? `blur(${card.blur}px)` : undefined,
    perspective: 1000,
  } as CSSProperties;

  return (
    <div
      style={vars}
      className={`absolute left-[var(--ml)] top-[var(--mt)] w-[var(--mw)] -translate-x-1/2 -translate-y-1/2 md:left-[var(--l)] md:top-[var(--t)] md:w-[var(--w)] ${
        card.mobile ? "" : "hidden md:block"
      }`}
    >
      <motion.div
        initial={hidden}
        animate={target}
        transition={transition}
        onAnimationComplete={() => {
          if (ready && !scattered && !entered) setEntered(true);
        }}
        className="will-change-transform"
      >
        <motion.div style={still ? { rotate: card.tilt } : { x, y, rotate, rotateY }} className="will-change-transform">
          <motion.div
            animate={still ? undefined : { rotate: [-1.2, 1.2, -1.2] }}
            transition={{ duration: 5 + index * 0.7, repeat: Infinity, ease: "easeInOut" }}
            style={{ originY: 0 }}
            className="relative [container-type:inline-size]"
          >
            {/* Lanyard strap */}
            <span
              className="absolute left-1/2 z-[3] -translate-x-1/2"
              style={{
                top: "-30cqw",
                width: "13.5cqw",
                height: "42cqw",
                background: "linear-gradient(to bottom, transparent, #E87E7F 38%, #E1000F 85%, #97050F)",
                boxShadow: "3px 5px 10px rgba(0,0,0,0.4)",
              }}
            />

            {/* The pass */}
            <div className="relative aspect-[320/490] overflow-hidden rounded-[5.8cqw] border border-white/[0.12] bg-[#1E1918] shadow-[0_28px_55px_-20px_#000]">
              <span
                className="absolute left-[42%] z-[4] w-[16%] rounded-full bg-[#EDE6DA]"
                style={{ top: "9cqw", height: "2.1cqw" }}
              />
              <div className="absolute inset-x-0 top-0 h-[73%]">
                <Image
                  src={card.src}
                  alt=""
                  fill
                  sizes="(max-width: 768px) 100px, 12vw"
                  priority={index < 3}
                  draggable={false}
                  className="object-cover [filter:saturate(.65)_contrast(1.1)]"
                />
              </div>
              <div
                className="absolute inset-x-0 bottom-0 bg-[linear-gradient(125deg,#2A1B1A,#1E1918)]"
                style={{ padding: "7.4cqw 6.8cqw 5.8cqw" }}
              >
                <span
                  className="block font-mono uppercase text-white/55"
                  style={{ fontSize: "3.7cqw", letterSpacing: "0.55cqw" }}
                >
                  {card.label}
                </span>
                <p
                  className="font-display text-[#EDE6DA]"
                  style={{ fontSize: "9cqw", lineHeight: 1.12, margin: "3.7cqw 0 6.3cqw" }}
                >
                  {card.title}
                </p>
                <div
                  className="flex items-center justify-between border-t border-white/[0.12] font-mono uppercase text-white/50"
                  style={{ paddingTop: "4.2cqw", fontSize: "3.2cqw", letterSpacing: "0.55cqw" }}
                >
                  <span>Onset Production</span>
                  <ArrowUpRight style={{ width: "6.3cqw", height: "6.3cqw" }} />
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      </motion.div>
    </div>
  );
}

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