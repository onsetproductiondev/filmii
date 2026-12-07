"use client";

/* =============================================================
 * SHOWREEL SCROLL REVEAL  (verostudio.com "essence" style)
 *
 *  1. Big editorial headline sits in the centre of a pinned
 *     (sticky) viewport, with a small video frame over it.
 *  2. Scrolling grows that small frame until it fills the
 *     whole screen (clip-path, GPU friendly, no layout).
 *  3. Once full screen, the section holds, sound starts and a
 *     caption rises: "From SHOOT, to GRADE, to SCREEN." The
 *     steps advance on their own while the video plays.
 *  4. Scrolling down from full screen stops the video + sound,
 *     and the page scrolls on normally.
 *
 * SOUND / PLAYBACK
 *  - Small frame (preview): plays muted.
 *  - Frame ~80% grown → full screen: sound turns on automatically.
 *    (Browsers only allow sound after the visitor has clicked,
 *    tapped or pressed a key. If they haven't, the first click /
 *    tap / key press anywhere turns it on, and a prompt says so.)
 *  - Scroll down from full screen: video + sound stop.
 *  - Space bar (while full screen): pause / play.
 *  - Tap / click the video: turns sound on if it's muted,
 *    otherwise pause / play.
 *
 * MOBILE / PORTRAIT
 *  Uses a separate 9:16 video (mobileVideoSrc) and grows the
 *  frame to the full portrait screen.
 * ============================================================= */

import {
  AnimatePresence,
  animate,
  motion,
  transform,
  useMotionValue,
  useMotionValueEvent,
  useScroll,
  useTransform,
  type MotionValue,
} from "framer-motion";
import { Pause, Play, Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, useState } from "react";

/* ---------- Content (edit freely) ---------- */

const STEPS = [
  { lead: "From", word: "SHOOT," },
  { lead: "to", word: "GRADE," },
  { lead: "to", word: "SCREEN." },
];

/* ---------- Scroll timeline (0 → 1 across the pinned section) ---------- */

const GROW: [number, number] = [0, 0.82]; // small frame → full screen
const CAPTION_IN: [number, number] = [0.78, 0.86]; // caption rises from the bottom
// Sound starts here: a little before full screen (frame ~80% grown)
const SOUND_AT = 0.66;
// Scrolling down past this point (after full screen) stops video + sound
const STOP_AT = 0.9;
// Caption steps advance on a timer while the video plays (ms per step)
const STEP_MS = 2800;

// Starting frame (relative to the screen)
const START = {
  widthDesktop: 0.1, // 10% of screen width
  widthMobile: 0.34,
  aspect: 4 / 5, // width / height
  centerY: 0.68, // overlaps the lower line of the headline
  centerYMobile: 0.64,
};

/* ---------- Helpers ---------- */

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const progressIn = (p: number, [a, b]: [number, number]) => clamp01((p - a) / (b - a));
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

interface Layout {
  W: number;
  H: number;
  mobile: boolean; // narrow screen (< 768px)
  portrait: boolean; // taller than wide → use the 9:16 video
}

interface ShowreelScrollRevealProps {
  videoSrc?: string;
  /** 9:16 video used on portrait screens (phones). */
  mobileVideoSrc?: string;
  posterSrc?: string;
  mobilePosterSrc?: string;
  /** Called with true while the video fills the screen. */
  onFullscreenChange?: (fullscreen: boolean) => void;
}

export default function ShowreelScrollReveal({
  videoSrc = "/showcase_video.mp4",
  mobileVideoSrc,
  posterSrc = "/showcase_poster.jpg",
  mobilePosterSrc,
  onFullscreenChange,
}: ShowreelScrollRevealProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const stickyRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const [layoutState, setLayoutState] = useState<Layout | null>(null);
  const [muted, setMuted] = useState(true);
  const [controlsOn, setControlsOn] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [isFull, setIsFull] = useState(false); // sound zone (near / at full screen)
  // Browser is blocking sound until the visitor interacts with the page
  const [soundBlocked, setSoundBlocked] = useState(false);
  // Brief centre icon after a Space / click toggle
  const [flash, setFlash] = useState<{ id: number; playing: boolean } | null>(null);

  const inViewRef = useRef(false);
  const fullscreenRef = useRef(false);
  // "preview" = small frame, "full" = full screen, "past" = scrolled beyond the section
  const zoneRef = useRef<"preview" | "full" | "past">("preview");
  const userPausedRef = useRef(false); // paused with Space / click: don't auto-resume
  const userMutedRef = useRef(false); // muted with the button: don't auto-unmute
  const flashIdRef = useRef(0);

  const layout = useMotionValue<Layout>({ W: 1, H: 1, mobile: false, portrait: false });

  const { scrollYProgress: p } = useScroll({
    target: sectionRef,
    offset: ["start start", "end end"],
  });

  /* ---------- Measure the screen ---------- */
  useEffect(() => {
    const sticky = stickyRef.current;
    if (!sticky) return;

    const measure = () => {
      const W = sticky.clientWidth;
      const H = sticky.clientHeight;
      const next = { W, H, mobile: W < 768, portrait: W / H < 1 };
      layout.set(next);
      // Only re-render when the breakpoint flips, not on every resize
      setLayoutState((prev) =>
        prev && prev.mobile === next.mobile && prev.portrait === next.portrait ? prev : next,
      );
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(sticky);
    return () => ro.disconnect();
  }, [layout]);

  /* ---------------------------------------------------------
   * The growing frame. Computed in JS (function form) so
   * Framer never hands it to a native ScrollTimeline.
   * --------------------------------------------------------- */
  const clipPath = useTransform(() => {
    const L = layout.get();
    const t = easeInOut(progressIn(p.get(), GROW));

    const w0 = L.W * (L.mobile ? START.widthMobile : START.widthDesktop);
    const h0 = w0 / START.aspect;
    const cy0 = L.H * (L.mobile ? START.centerYMobile : START.centerY);

    // Grows to the full screen (16:9-ish on desktop, 9:16 on phones)
    const w = lerp(w0, L.W, t);
    const h = lerp(h0, L.H, t);
    const cy = lerp(cy0, L.H / 2, t);

    const top = cy - h / 2;
    const bottom = L.H - (cy + h / 2);
    const side = (L.W - w) / 2;
    const radius = lerp(4, 0, t);

    return `inset(${top}px ${side}px ${bottom}px ${side}px round ${radius}px)`;
  });

  // Slight zoom-out inside the frame while it grows
  const videoScale = useTransform(() => lerp(1.25, 1, easeInOut(progressIn(p.get(), GROW))));

  const map = (inp: number[], out: number[]) => () => transform(p.get(), inp, out);

  const captionY = useTransform(map(CAPTION_IN, [100, 0]));
  const captionY_pct = useTransform(captionY, (v) => `${v}%`);
  const overlayOpacity = useTransform(map(CAPTION_IN, [0, 1]));
  // Active caption step (0 → 2), animated on a timer while the video plays
  const stepIndex = useMotionValue(0);

  useEffect(() => {
    if (!isFull) {
      stepIndex.set(0);
      return;
    }
    if (!playing) return;

    const id = window.setInterval(() => {
      const next = (Math.round(stepIndex.get()) + 1) % STEPS.length;
      void animate(stepIndex, next, { duration: next === 0 ? 0.3 : 0.6, ease: "easeInOut" });
    }, STEP_MS);
    return () => window.clearInterval(id);
  }, [isFull, playing, stepIndex]);

  /* ---------------------------------------------------------
   * PLAYBACK
   *
   * Browsers only allow sound after the visitor has clicked,
   * tapped or pressed a key on the page (scrolling doesn't
   * count). If they haven't yet, the video stays muted and the
   * sound button pulses so they can turn it on with one tap.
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
      // Sound blocked: keep playing silently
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

  /** Puts the video in the right state for the current zone. */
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

    // preview: small frame plays silently
    playVideo(false);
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
      // Leaving full screen resets a Space-pause, so it plays again next time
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

  /* ---------- Tap / click on the video ----------
   * Muted because the browser blocked sound → first tap turns
   * sound on. Otherwise a tap pauses / plays.            */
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

    // Playing silently because the browser blocked sound: this key press
    // counts as interaction, so turn the sound on instead of pausing
    if (!video.paused && video.muted && !userMutedRef.current) {
      setSoundBlocked(false);
      playVideo(true);
      setFlash({ id: ++flashIdRef.current, playing: true });
      return;
    }

    if (video.paused) {
      userPausedRef.current = false;
      // A key press / click counts as interaction, so sound is allowed now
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
      if (zoneRef.current !== "full" || !inViewRef.current) return; // normal page scroll otherwise

      // Don't hijack Space while typing or on a focused button/link
      const el = e.target as HTMLElement | null;
      if (el?.closest("input, textarea, select, button, a, [contenteditable='true']")) return;

      e.preventDefault();
      if (!e.repeat) togglePlay();
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }); // re-binds each render so togglePlay is always current

  useEffect(() => {
    if (!flash) return;
    const t = window.setTimeout(() => setFlash(null), 700);
    return () => window.clearTimeout(t);
  }, [flash]);

  /* ---------------------------------------------------------
   * Sound unlock: the first click / tap / key press anywhere on
   * the page (while the video is in the sound zone) turns sound on.
   * Taps on the video itself and Space are handled separately.
   * --------------------------------------------------------- */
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
  }); // re-binds each render so playVideo is always current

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
  // Wait for the first measure so phones never start downloading the desktop file
  const src = !layoutState ? undefined : portrait && mobileVideoSrc ? mobileVideoSrc : videoSrc;
  const poster = portrait && mobilePosterSrc ? mobilePosterSrc : posterSrc;

  /* ---------------------------------------------------------
   * RENDER
   * --------------------------------------------------------- */
  return (
    <section
      ref={sectionRef}
      id="archive"
      aria-labelledby="archive-title"
      className="relative h-[300vh] bg-[#050505] md:h-[340vh]"
    >
      <div ref={stickyRef} className="sticky top-0 h-svh w-full overflow-hidden">
        {/* ---------- HEADLINE (stays put, the frame grows over it) ---------- */}
        <div className="absolute inset-0 flex flex-col items-center justify-center px-5 pb-[14svh] text-center text-white">
          <p className="mb-5 font-serif text-sm tracking-[0.08em] text-neutral-300 md:mb-7 md:text-base">
            <em className="italic">the</em> ESSENCE <em className="italic">of</em> ONSET
          </p>
          <h2
            id="archive-title"
            className="font-serif text-[clamp(2.6rem,7.4vw,7rem)] font-normal leading-[0.98] tracking-[-0.01em]"
          >
            <span className="block">
              <em className="italic">where</em> VISION
            </span>
            <span className="block">
              <em className="italic">meets</em> <span className="text-[#E50914]">CRAFT</span>
            </span>
          </h2>
        </div>

        {/* ---------- GROWING VIDEO FRAME ---------- */}
        <motion.div
          style={{ clipPath }}
          className="absolute inset-0 z-10 overflow-hidden bg-black will-change-[clip-path]"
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
            aria-label="Onset Production director's cut showreel"
          />
        </motion.div>

        {/* Bottom shade so the caption reads over the video */}
        <motion.div
          style={{ opacity: overlayOpacity }}
          className="pointer-events-none absolute inset-0 z-20 bg-gradient-to-t from-black/70 via-black/0 to-black/25"
        />

        {/* ---------- STEP DOTS (left) ---------- */}
        <motion.div
          style={{ opacity: overlayOpacity }}
          className="absolute left-4 top-1/2 z-30 flex -translate-y-1/2 flex-col gap-2.5 md:left-8"
          aria-hidden
        >
          {STEPS.map((s, i) => (
            <StepDot key={s.word} index={i} stepIndex={stepIndex} />
          ))}
        </motion.div>

        {/* ---------- CAPTION (rises from the bottom) ---------- */}
        <div className="absolute inset-x-0 bottom-[calc(1.75rem+env(safe-area-inset-bottom))] z-30 overflow-hidden px-6 md:bottom-10">
          <motion.p
            style={{ y: captionY_pct }}
            className="text-center font-serif text-[clamp(1.45rem,4.2vw,3.6rem)] leading-tight text-white will-change-transform"
          >
            {STEPS.map((s, i) => (
              <CaptionStep key={s.word} index={i} stepIndex={stepIndex} lead={s.lead} word={s.word} />
            ))}
          </motion.p>
        </div>

        {/* ---------- TAP HINT (phones / tablets) ---------- */}
        <motion.p
          style={{ opacity: overlayOpacity }}
          className="pointer-events-none absolute inset-x-0 bottom-[calc(0.6rem+env(safe-area-inset-bottom))] z-30 text-center font-mono text-[10px] uppercase tracking-[0.22em] text-white/50 md:hidden"
          aria-hidden
        >
          {muted ? "Tap video for sound" : playing ? "Tap video to pause" : "Tap video to play"}
        </motion.p>

        {/* ---------- "CLICK FOR SOUND" PROMPT (only if the browser blocked sound) ---------- */}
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
              <span className="relative flex h-8 w-8 items-center justify-center rounded-full bg-[#E50914]">
                <span className="absolute inset-0 animate-ping rounded-full bg-[#E50914]/60" />
                <Volume2 size={16} className="relative" />
              </span>
              <span className="font-mono text-[11px] uppercase tracking-[0.2em] md:text-xs">
                <span className="md:hidden">Tap for sound</span>
                <span className="hidden md:inline">Click anywhere for sound</span>
              </span>
            </motion.button>
          )}
        </AnimatePresence>

        {/* ---------- PLAY / PAUSE FLASH (centre) ---------- */}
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

        {/* ---------- SOUND ---------- */}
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
            <span className="absolute inset-0 -z-10 animate-ping rounded-full border border-[#E50914]/60" />
          )}
          {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
          {muted ? "Tap for sound" : "Sound on"}
        </motion.button>
      </div>
    </section>
  );
}

/* ---------- Caption step: bright when active, dimmed otherwise ---------- */
function CaptionStep({
  index,
  stepIndex,
  lead,
  word,
}: {
  index: number;
  stepIndex: MotionValue<number>;
  lead: string;
  word: string;
}) {
  const opacity = useTransform(stepIndex, (v) => lerp(0.35, 1, clamp01(1 - Math.abs(v - index) * 1.6)));
  return (
    <motion.span style={{ opacity }} className="inline-block whitespace-nowrap">
      <em className="italic">{lead}</em> {word}
      {index < STEPS.length - 1 ? "\u00A0" : ""}
    </motion.span>
  );
}

function StepDot({ index, stepIndex }: { index: number; stepIndex: MotionValue<number> }) {
  const opacity = useTransform(stepIndex, (v) => lerp(0.3, 1, clamp01(1 - Math.abs(v - index) * 1.6)));
  const scale = useTransform(stepIndex, (v) => lerp(1, 1.5, clamp01(1 - Math.abs(v - index) * 1.6)));
  return <motion.span style={{ opacity, scale }} className="block h-1.5 w-1.5 rounded-full bg-white" />;
}