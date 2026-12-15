"use client";

/* =============================================================
 * HERO + SHOWREEL REVEAL  (thinkcompany.com style)
 *
 *  1. Big two-line headline in the centre, three photos around
 *     it (top, left, right) and the showreel as a card peeking
 *     up from the bottom. Noise background that drifts with
 *     scroll a little ahead of the content.
 *  2. Scrolling: headline + photos move away, the video card
 *     rises and grows until it fills the WHOLE screen.
 *  3. Full screen: the caption rises and highlights letter by
 *     letter as you scroll: "From SHOOT, to GRADE, to SCREEN."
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
 * PHOTOS: replace the three `src` values in HERO_IMAGES below.
 *         (They show on tablet / desktop only, hidden on phones.)
 * ============================================================= */

import {
  AnimatePresence,
  motion,
  transform,
  useMotionValue,
  useMotionValueEvent,
  useScroll,
  useTransform,
  type MotionValue,
} from "framer-motion";
import Image from "next/image";
import { Pause, Play, Volume2, VolumeX } from "lucide-react";
import { useSound } from "@/components/fx/SoundProvider";
import { useEffect, useRef, useState } from "react";

/* ---------- Content (edit freely) ---------- */

// Placeholder photos: swap these for your own (local "/images/..." or Unsplash)
const HERO_IMAGES = {
  top: {
    src: "https://images.unsplash.com/photo-1485846234645-a62644f84728?q=80&w=900&auto=format&fit=crop",
    alt: "Crew setting up a shot",
  },
  left: {
    src: "https://images.unsplash.com/photo-1574717024653-61fd2cf4d44d?q=80&w=900&auto=format&fit=crop",
    alt: "Cinema camera on set",
  },
  right: {
    src: "https://images.unsplash.com/photo-1492691527719-9d1e07e534b4?q=80&w=900&auto=format&fit=crop",
    alt: "Director behind the camera",
  },
};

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

const EXIT: [number, number] = [0, 0.26]; // headline + photos move away
const GROW: [number, number] = [0.02, 0.32]; // card → full screen
const CAPTION_IN: [number, number] = [0.3, 0.38]; // caption rises from the bottom
const HIGHLIGHT: [number, number] = [0.4, 0.84]; // caption lights up letter by letter
// 0.84 → 1: short hold on the complete line, then the page scrolls on
const SOUND_AT = 0.25; // sound starts (card ~80% grown)
const STOP_AT = 0.999; // video + sound stop once the section has scrolled away

// Starting card (relative to the screen)
const CARD = {
  widthDesktop: 0.285, // 28.5% of screen width
  widthMobile: 0.7,
  aspect: 16 / 10, // width / height
  topDesktop: 0.75, // top edge at 75% of screen height
  topMobile: 0.76,
};

// Space kept between the "Start a project" button and the video card
const CARD_GAP = 24;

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
   * HEADLINE + PHOTOS leave as the card grows
   * --------------------------------------------------------- */
  const exitT = useTransform(() => easeInOut(progressIn(p.get(), EXIT)));

  const headlineY = useTransform(() => -exitT.get() * layout.get().H * 0.22);
  const headlineOpacity = useTransform(() => 1 - clamp01(exitT.get() * 1.6));
  const headlineScale = useTransform(() => lerp(1, 0.94, exitT.get()));

  const topImgY = useTransform(() => -exitT.get() * layout.get().H * 0.45);
  const leftImgX = useTransform(() => -exitT.get() * layout.get().W * 0.22);
  const leftImgY = useTransform(() => -exitT.get() * layout.get().H * 0.18);
  const rightImgX = useTransform(() => exitT.get() * layout.get().W * 0.22);
  const rightImgY = useTransform(() => -exitT.get() * layout.get().H * 0.3);
  const imgOpacity = useTransform(() => 1 - clamp01((exitT.get() - 0.55) * 2.2));

  /* ---------------------------------------------------------
   * THE VIDEO CARD → FULL SCREEN (clip-path, GPU friendly)
   * --------------------------------------------------------- */
  const growT = useTransform(() => easeInOut(progressIn(p.get(), GROW)));

  const clipPath = useTransform(() => {
    const L = layout.get();
    const t = growT.get();

    const w0 = L.W * (L.mobile ? CARD.widthMobile : CARD.widthDesktop);
    const h0 = w0 / CARD.aspect;
    // Starts below the button (never touching it), but always peeks into view
    const top0 = Math.min(
      Math.max(L.H * (L.mobile ? CARD.topMobile : CARD.topDesktop), L.ctaBottom + CARD_GAP),
      L.H * 0.9,
    );

    const w = lerp(w0, L.W, t);
    const h = lerp(h0, L.H, t);
    const top = lerp(top0, 0, t);

    const side = (L.W - w) / 2;
    const bottom = Math.max(0, L.H - (top + h)); // card runs off the bottom edge at first
    const radius = 0; // square corners, like the photos

    return `inset(${top}px ${side}px ${bottom}px ${side}px round ${radius}px)`;
  });

  // Slight zoom-out inside the card while it grows
  const videoScale = useTransform(() => lerp(1.2, 1, growT.get()));

  const map = (inp: number[], out: number[]) => () => transform(p.get(), inp, out);

  const captionY = useTransform(map(CAPTION_IN, [100, 0]));
  const captionY_pct = useTransform(captionY, (v) => `${v}%`);
  const overlayOpacity = useTransform(map(CAPTION_IN, [0, 1]));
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

  useMotionValueEvent(p, "change", (prog) => {
    const on = prog >= CAPTION_IN[0];
    setControlsOn((prev) => (prev === on ? prev : on));

    const full = prog >= GROW[1] && prog < 1;
    if (full !== fullscreenRef.current) {
      fullscreenRef.current = full;
      onFullscreenChange?.(full);
    }

    const zone = prog >= STOP_AT ? "past" : prog >= SOUND_AT ? "full" : "preview";
    if (zone !== zoneRef.current) {
      zoneRef.current = zone;
      setIsFull(zone === "full");
      if (zone !== "full") userPausedRef.current = false;
      syncPlayback();
    }
  });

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
      className="relative h-[460vh] bg-[#0B0A0A] md:h-[520vh]"
    >
      <div ref={stickyRef} className="sticky top-0 h-svh w-full select-none overflow-hidden">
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

        {/* ---------- HEADLINE BLOCK ----------
            Desktop: starts at 24% of the screen height, below the top photo
            (which ends at 19%), like thinkcompany.com. Phones: centred. */}
        <motion.div
          style={{ y: headlineY, opacity: headlineOpacity, scale: headlineScale }}
          className="absolute inset-0 z-[5] flex flex-col items-center justify-center px-5 pb-[20svh] pt-24 text-center will-change-transform md:justify-start md:pb-0 md:pt-[24svh]"
        >
          {/* Measured: the video card always starts below this block */}
          <div ref={contentRef} className="flex w-full flex-col items-center">
            <h1
              id="hero-title"
              className="font-display text-[clamp(2.5rem,11.5vw,3.5rem)] leading-[0.95] md:text-[min(5.6vw,11.5svh)]"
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
              className="mt-4 max-w-[56rem] font-sans text-[15px] leading-snug text-white/85 sm:text-[17px] md:mt-5 md:text-[clamp(1rem,1.15vw,1.35rem)]"
            >
              {SUBTEXT}
            </motion.p>

            {/* "Start a project" button: a red line runs around the border */}
            <motion.div {...enter(0.7, { y: 24 })} className="mt-7 md:mt-10">
              <a
                href="#contact"
                onMouseEnter={playHoverSound}
                onClick={playShutterSound}
                className="group relative inline-flex items-center rounded-full bg-white/[0.04] px-10 py-4 font-sans text-sm text-white/90 shadow-[0_0_40px_-12px_rgba(225,0,15,0.55)] backdrop-blur-sm transition-colors hover:bg-white/[0.08] hover:text-white md:px-14 md:py-5 md:text-lg"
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
          </div>
        </motion.div>

        {/* ---------- GROWING VIDEO CARD ---------- */}
        <motion.div
          initial={{ y: "35vh" }}
          animate={ready ? { y: 0 } : undefined}
          transition={{ duration: 1.3, ease: EASE_OUT, delay: 0.55 }}
          className="absolute inset-0 z-10"
        >
          <motion.div style={{ clipPath }} className="absolute inset-0 overflow-hidden bg-black will-change-[clip-path]">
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
        </motion.div>

        {/* ---------- PHOTOS (top, left, right) — desktop / tablet only ---------- */}
        {/* Top: flush with the top edge, ends at 19% (above the headline) */}
        <motion.div
          style={{ y: topImgY, opacity: imgOpacity }}
          className="absolute z-20 hidden will-change-transform md:block md:left-[37.75vw] md:top-0 md:h-[19svh] md:w-[17.5vw]"
        >
          <HeroPhoto {...HERO_IMAGES.top} motionProps={enter(0.05, { y: -40 })} priority />
        </motion.div>

        {/* Left */}
        <motion.div
          style={{ x: leftImgX, y: leftImgY, opacity: imgOpacity }}
          className="absolute z-20 hidden will-change-transform md:block md:left-0 md:top-[28svh] md:h-[49svh] md:w-[14vw]"
        >
          <HeroPhoto {...HERO_IMAGES.left} motionProps={enter(0.2, { y: 60 })} priority />
        </motion.div>

        {/* Right */}
        <motion.div
          style={{ x: rightImgX, y: rightImgY, opacity: imgOpacity }}
          className="absolute z-20 hidden will-change-transform md:block md:right-0 md:top-[26.5svh] md:h-[35svh] md:w-[14vw]"
        >
          <HeroPhoto {...HERO_IMAGES.right} motionProps={enter(0.32, { y: 60 })} priority />
        </motion.div>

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

/* ---------- One photo with its entrance animation (square corners) ---------- */
function HeroPhoto({
  src,
  alt,
  motionProps,
  priority = false,
}: {
  src: string;
  alt: string;
  motionProps: object;
  priority?: boolean;
}) {
  return (
    <motion.div {...motionProps} className="relative h-full w-full overflow-hidden">
      <Image src={src} alt={alt} fill priority={priority} sizes="20vw" className="object-cover" />
    </motion.div>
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