"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { animate, useInView, useReducedMotion } from "framer-motion";
import { RevealDiv } from "@/components/ui/reveal";
import { useSound } from "@/components/fx/SoundProvider";

const labels = [
  "WARNER RECORDS",
  "UNIVERSAL MUSIC",
  "INTERSCOPE RECORDS",
  "SONY MUSIC",
  "DEF JAM RECORDINGS",
  "EMPIRE DISTRIBUTION",
  "ATLANTIC RECORDS",
  "EPIC RECORDS",
];

const stats = [
  { value: 150, decimals: 0, suffix: "+", label: "Music videos", accent: false },
  { value: 45, decimals: 0, suffix: "+", label: "EP visualizers", accent: true },
  { value: 99.8, decimals: 1, suffix: "%", label: "On-time dispatch", accent: false },
];

/* Mobile only: number counts up when it scrolls into view */
function CountUp({ value, decimals, suffix }: { value: number; decimals: number; suffix: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-40px" });
  const reduce = useReducedMotion();
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    if (!inView) return;
    const controls = animate(0, value, {
      duration: reduce ? 0 : 1.6,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => setDisplay(v),
    });
    return () => controls.stop();
  }, [inView, reduce, value]);

  return (
    <span ref={ref} className="tabular-nums">
      {display.toFixed(decimals)}
      {suffix}
    </span>
  );
}

/* Mobile only: running camera timecode for the viewfinder overlay */
function Timecode() {
  const [frame, setFrame] = useState(0);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (reduce) return;
    const id = setInterval(() => setFrame((f) => f + 1), 1000 / 24);
    return () => clearInterval(id);
  }, [reduce]);

  const pad = (n: number) => String(n).padStart(2, "0");
  const sec = Math.floor(frame / 24);
  return (
    <span className="tabular-nums">{`00:${pad(Math.floor(sec / 60) % 60)}:${pad(sec % 60)}:${pad(frame % 24)}`}</span>
  );
}

export default function AboutSection() {
  const { playHoverSound } = useSound();

  return (
    <section id="about" className="relative py-10 sm:py-24 md:py-32 px-4 sm:px-8 lg:px-12 bg-grain text-white overflow-hidden">
      <div className="max-w-7xl mx-auto">
        {/* Editorial Section Header */}
        <RevealDiv
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ type: "spring", stiffness: 90, damping: 25, mass: 0.8, restDelta: 0.001 }}
                    className="flex flex-col md:flex-row md:items-end justify-between mb-7 sm:mb-14 md:mb-20 border-b border-white/10 pb-6 sm:pb-8"
        >
          <div>
            <h2 className="font-display text-[1.7rem] sm:text-6xl lg:text-7xl text-white">
              Our <span className="serif-em">story</span>
            </h2>
          </div>
        </RevealDiv>

        {/* ================= MOBILE / TABLET LAYOUT (below lg) ================= */}
        <div className="lg:hidden mb-10 sm:mb-16">
          {/* Cinematic viewfinder card, edge to edge */}
          <RevealDiv
            initial={{ opacity: 0, y: 40, scale: 0.97 }}
            whileInView={{ opacity: 1, y: 0, scale: 1 }}
            viewport={{ once: true, margin: "-40px" }}
            transition={{ type: "spring", stiffness: 90, damping: 25, mass: 0.8, restDelta: 0.001 }}
            className="relative -mx-4 sm:-mx-8 mb-8"
          >
            <div className="relative aspect-[4/5] sm:aspect-[16/11] overflow-hidden bg-[#131115]">
              <Image
                src="https://images.unsplash.com/photo-1517604931442-7e0c8ed2963c?q=80&w=1400&auto=format&fit=crop"
                alt="Founder on set with cinema camera"
                fill
                loading="lazy"
                sizes="100vw"
                className="object-cover filter contrast-125 brightness-75"
              />
              <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/10 to-[#0B0A0A] pointer-events-none" />

              {/* Viewfinder overlay */}
              <div className="absolute inset-0 pointer-events-none p-5 sm:p-8 font-mono text-[10px] sm:text-xs uppercase tracking-widest text-white/80">
                <div className="flex justify-between items-center">
                  <span className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-[#E1000F] animate-pulse" />
                    REC
                  </span>
                  <Timecode />
                </div>
                <span className="absolute top-12 left-5 sm:left-8 w-5 h-5 border-t border-l border-white/50" />
                <span className="absolute top-12 right-5 sm:right-8 w-5 h-5 border-t border-r border-white/50" />
                <span className="absolute top-[45%] left-1/2 -translate-x-1/2 w-6 h-px bg-white/40" />
                <span className="absolute top-[45%] left-1/2 -translate-y-1/2 -translate-x-1/2 h-6 w-px bg-white/40" />
              </div>

              {/* Headline over the image */}
              <div className="absolute bottom-0 left-0 right-0 px-5 sm:px-8 pb-6 sm:pb-10">
                {/* <span className="inline-flex items-center gap-2 mb-4 px-3 py-1.5 rounded-full bg-black/50 backdrop-blur-md border border-white/10 font-mono text-[10px] uppercase tracking-widest">
                  <span className="text-[#E1000F] font-bold">Founder</span>
                  <span className="text-white/30">/</span>
                  <span className="text-white">Narendra @onset</span>
                </span> */}
                <h3 className="font-display text-[2.3rem] sm:text-6xl text-white leading-[0.92]">
                  We don&apos;t just film. <br />
                  We create <span className="serif-em">culture.</span>
                </h3>
              </div>
            </div>
          </RevealDiv>

          {/* Intro */}
          <RevealDiv
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-40px" }}
            transition={{ type: "spring", stiffness: 90, damping: 25, mass: 0.8, restDelta: 0.001 }}
            className="border-l-2 border-[#E1000F] pl-4 mb-8"
          >
            <p className="text-neutral-300 font-sans text-[15px] sm:text-lg font-light leading-relaxed">
              <strong className="text-white font-medium">onsetproduction</strong> was built for directors, record
              labels, and independent creators who demand visual excellence. Born on real sets with raw lighting,
              heavy bass, and pure black aesthetics.
            </p>
          </RevealDiv>

          {/* Stats */}
          <RevealDiv
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-40px" }}
            transition={{ type: "spring", stiffness: 90, damping: 25, mass: 0.8, restDelta: 0.001 }}
            className="grid grid-cols-3 rounded-2xl border border-white/10 overflow-hidden mb-8 bg-white/[0.02]"
          >
            {stats.map((st, i) => (
              <div
                key={st.label}
                className={`relative px-3 py-5 sm:py-7 text-center ${i > 0 ? "border-l border-white/10" : ""} ${st.accent ? "bg-[#E1000F]/[0.08]" : ""}`}
              >
                {st.accent && <span className="absolute top-0 left-0 right-0 h-[2px] bg-[#E1000F]" />}
                <span
                  className={`font-display text-[1.7rem] sm:text-4xl leading-none block ${st.accent ? "text-[#E1000F]" : "text-white"}`}
                >
                  <CountUp value={st.value} decimals={st.decimals} suffix={st.suffix} />
                </span>
                <span className="font-mono text-[9px] sm:text-[11px] text-neutral-400 uppercase tracking-wider mt-2 block leading-tight">
                  {st.label}
                </span>
              </div>
            ))}
          </RevealDiv>

          {/* Crew note */}
          <RevealDiv
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-40px" }}
            transition={{ type: "spring", stiffness: 90, damping: 25, mass: 0.8, restDelta: 0.001 }}
            className="relative rounded-2xl border border-white/10 bg-[#131115] p-5 sm:p-8 overflow-hidden"
          >
            <span aria-hidden className="absolute -top-6 right-3 serif-em text-[9rem] leading-none text-[#E1000F]/20 select-none">
              &rdquo;
            </span>
            <span className="font-mono text-[10px] sm:text-xs text-[#E1000F] uppercase tracking-widest block mb-3">
              From the crew
            </span>
            <p className="relative text-neutral-300 font-sans text-[15px] sm:text-lg font-light leading-relaxed">
              We eliminate technical friction between concept and final master. Whether directing a multi-location
              music video or dispatching an ARRI Alexa LF package at 4 AM, our crew operates with{" "}
              <span className="serif-em text-white">absolute precision.</span>
            </p>
            <div className="flex items-center gap-3 mt-5 pt-5 border-t border-white/10">
              <span className="w-9 h-9 rounded-full bg-[#E1000F] flex items-center justify-center font-display text-sm text-white">
                N
              </span>
              <div className="leading-tight">
                <span className="font-display text-white block">Narendra</span>
                <span className="font-mono text-[10px] text-neutral-500 uppercase tracking-widest">
                  Founder &amp; Executive Director
                </span>
              </div>
            </div>
          </RevealDiv>
        </div>

        {/* ================= DESKTOP LAYOUT (lg and up) — unchanged ================= */}
        {/* Manifesto Content (Left) & Image (Right) with Framer Motion Entrance */}
        <div className="hidden lg:grid grid-cols-1 lg:grid-cols-12 gap-7 md:gap-12 items-center mb-10 md:mb-28">
          <RevealDiv
            initial={{ opacity: 0, x: -80 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, margin: "-80px" }}
            transition={{ type: "spring", stiffness: 90, damping: 25, mass: 0.8, restDelta: 0.001 }}
                        className="lg:col-span-7 space-y-5 sm:space-y-8"
          >
            <h3 className="font-display text-[1.61rem] sm:text-6xl lg:text-7xl text-white leading-[0.92]">
              We don&apos;t just film. <br />
              We create <span className="serif-em">culture.</span>
            </h3>

            <p className="text-neutral-300 font-sans text-sm sm:text-xl font-light leading-relaxed max-w-2xl">
              <strong className="text-white font-medium">onsetproduction</strong> was built for directors, record labels, and independent creators who demand visual excellence. Born on real sets with raw lighting, heavy bass, and pure black aesthetics.
            </p>

            <p className="text-neutral-400 font-sans text-sm sm:text-base font-light leading-relaxed max-w-2xl">
              We eliminate technical friction between concept and final master. Whether directing a multi-location music video or dispatching an ARRI Alexa LF package at 4 AM, our crew operates with absolute precision.
            </p>

            <div className="grid grid-cols-3 gap-3 sm:gap-8 pt-6 sm:pt-8 border-t border-white/10 font-mono">
              <div>
                <span className="font-display text-2xl sm:text-[2.6rem] text-white block">150+</span>
                <span className="text-[10px] sm:text-xs text-neutral-400 uppercase mt-1 block leading-tight">MUSIC VIDEOS</span>
              </div>
              <div>
                <span className="font-display text-2xl sm:text-[2.6rem] text-[#E1000F] block">45+</span>
                <span className="text-[10px] sm:text-xs text-neutral-400 uppercase mt-1 block leading-tight">EP VISUALIZERS</span>
              </div>
              <div>
                <span className="font-display text-2xl sm:text-[2.6rem] text-white block">99.8%</span>
                <span className="text-[10px] sm:text-xs text-neutral-400 uppercase mt-1 block leading-tight">ON-TIME DISPATCH</span>
              </div>
            </div>
          </RevealDiv>

          <RevealDiv
            initial={{ opacity: 0, x: 80 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, margin: "-80px" }}
            transition={{ type: "spring", stiffness: 90, damping: 25, mass: 0.8, restDelta: 0.001 }}
                        className="lg:col-span-5"
          >
            <div className="relative rounded-2xl sm:rounded-3xl overflow-hidden bg-[#131115] border border-white/10 aspect-[4/5] shadow-2xl">
              <Image
                src="https://images.unsplash.com/photo-1517604931442-7e0c8ed2963c?q=80&w=2070&auto=format&fit=crop"
                alt="Founder on set with cinema camera"
                fill
                loading="lazy"
                sizes="(max-width: 1024px) 100vw, 40vw"
                className="object-cover filter contrast-125 brightness-90"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-transparent opacity-80 pointer-events-none" />

              <div className="absolute bottom-5 left-5 right-5 sm:bottom-8 sm:left-8 sm:right-8 space-y-1">
                <span className="text-[11px] font-mono text-[#E1000F] uppercase tracking-widest block font-bold">
                  FOUNDER & EXECUTIVE DIRECTOR
                </span>
                <h4 className="font-display text-xl sm:text-3xl text-white">
                  NARENDRA @ONSET
                </h4>
              </div>
            </div>
          </RevealDiv>
        </div>

        {/* Client Marquee */}
        <RevealDiv
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-40px" }}
          transition={{ type: "spring", stiffness: 90, damping: 25, mass: 0.8, restDelta: 0.001 }}
                    className="border-t border-b border-white/10 py-5 md:py-10 space-y-3 sm:space-y-4"
        >
          <span className="font-mono text-[11px] sm:text-[13px] text-neutral-500 uppercase tracking-wider sm:tracking-widest block text-center px-2">
            TRUSTED BY WORLD-CLASS RECORD LABELS & DIRECTORS
          </span>

          <div className="marquee-viewport relative overflow-hidden w-full flex">
            <div className="flex shrink-0 animate-marquee py-2">
              {labels.concat(labels).map((label, idx) => (
                <span
                  key={idx}
                  onMouseEnter={playHoverSound}
                  className="pr-8 sm:pr-12 font-display text-xl sm:text-3xl text-neutral-500 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
                >
                  {label} <span className="text-[#E1000F] ml-8 sm:ml-12">•</span>
                </span>
              ))}
            </div>
          </div>
        </RevealDiv>
      </div>
    </section>
  );
}