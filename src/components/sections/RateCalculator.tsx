"use client";

import { useMemo, useState } from "react";
import { RevealDiv } from "@/components/ui/reveal";
import { ArrowRight } from "lucide-react";
import { useSound } from "@/components/fx/SoundProvider";

/* Option buttons.
   Phones / tablets: selected = solid red tile, others = dark tiles (inside the options box).
   Desktop (lg): the original outlined look. No dots anywhere. */
const optionBtn = (selected: boolean) =>
  `min-h-[48px] w-full min-w-0 rounded-xl border px-2 py-2.5 sm:px-4 sm:py-3.5 text-center font-mono text-[11px] leading-tight sm:text-[13px] tracking-[0.04em] sm:tracking-wider uppercase transition-colors flex items-center justify-center cursor-pointer active:scale-[0.98] ${
    selected
      ? "bg-[#E1000F] border-[#E1000F] text-[#EDE6DA] font-bold lg:bg-white/10 lg:border-white lg:text-white"
      : "bg-[#1E1B19] border-transparent text-neutral-300 font-medium lg:bg-white/[0.02] lg:border-white/10 hover:text-white lg:hover:border-neutral-500"
  }`;

/* step label above each group */
const stepLabel =
  "block font-mono text-[10.5px] sm:text-[13px] text-neutral-400 lg:text-[#E1000F] font-semibold uppercase tracking-[0.12em] sm:tracking-[0.15em]";

export default function RateCalculator() {
  const { playHoverSound, playShutterSound } = useSound();

  const [days, setDays] = useState<number>(2);
  const [projectType, setProjectType] = useState<"mv" | "ep" | "commercial" | "realestate">("mv");
  const [crewTier, setCrewTier] = useState<"minimal" | "standard" | "full">("standard");
  const [cameraTier, setCameraTier] = useState<"fx9" | "red" | "arri">("arri");
  const [vfxTier, setVfxTier] = useState<boolean>(true);

  // Price calculation: recomputed only when an input actually changes
  const estimatedTotal = useMemo(() => {
    // All prices are in INR (₹) per shoot day, except post production (one-time)
    let base = 50000;
    if (projectType === "ep") base = 85000;
    if (projectType === "commercial") base = 110000;
    if (projectType === "realestate") base = 30000;

    let crewCost = 18000;
    if (crewTier === "standard") crewCost = 35000;
    if (crewTier === "full") crewCost = 70000;

    let cameraCost = 10000;
    if (cameraTier === "red") cameraCost = 20000;
    if (cameraTier === "arri") cameraCost = 30000;

    const vfxCost = vfxTier ? 40000 : 0;

    const totalPerDay = base + crewCost + cameraCost;
    return totalPerDay * days + vfxCost;
  }, [days, projectType, crewTier, cameraTier, vfxTier]);

  const handleApplyToQuote = () => {
    playShutterSound();
    const contactSection = document.getElementById("contact");
    if (contactSection) {
      contactSection.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <section id="calculator" className="relative py-10 sm:py-24 md:py-32 px-4 sm:px-8 lg:px-12 bg-grain text-white overflow-hidden">
      <div className="max-w-7xl mx-auto">
        {/* Section Header */}
        <RevealDiv
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ type: "spring", stiffness: 90, damping: 25, mass: 0.8, restDelta: 0.001 }}
          className="flex flex-col md:flex-row md:items-end justify-between mb-7 sm:mb-12 md:mb-16 border-b border-white/10 pb-6 sm:pb-8"
        >
          <div>
            <h2 className="font-display text-[clamp(1.7rem,8.07vw,2.55rem)] sm:text-6xl lg:text-7xl text-white leading-[0.9]">
              Plan your <br className="hidden sm:block" />
              <span className="serif-em">production</span>
            </h2>
          </div>
          <p className="text-neutral-400 font-sans text-[13px] sm:text-base max-w-md mt-3 md:mt-0 leading-relaxed font-light">
            Build your production setup and get a clear estimate for your project.
          </p>
        </RevealDiv>

        {/* Clean Editorial Two-Column Estimator */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-12 items-start">
          {/* Left Configuration Panel (Enters from Left) */}
          <RevealDiv
            initial={{ opacity: 0, x: -40 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, margin: "-80px" }}
            transition={{ type: "spring", stiffness: 90, damping: 25, mass: 0.8, restDelta: 0.001 }}
            className="lg:col-span-7 min-w-0 rounded-2xl border border-white/[0.07] bg-[#151312] p-4 sm:p-6 divide-y divide-white/[0.07] [&>*]:py-4 [&>*:first-child]:pt-0 [&>*:last-child]:pb-0 lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0 lg:divide-y-0 lg:space-y-10 lg:[&>*]:py-0"
          >
            {/* 01. Shoot Duration */}
            <div className="space-y-2 sm:space-y-3">
              <span className={stepLabel}>
                01 / SHOOT DURATION
              </span>
              <div className="flex items-center justify-between rounded-xl bg-[#1E1B19] p-1.5 sm:p-3 w-full sm:max-w-sm lg:bg-white/[0.02] lg:border lg:border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    playHoverSound();
                    setDays((prev) => Math.max(1, prev - 1));
                  }}
                  aria-label="Decrease shoot duration by 1 day"
                  className="w-11 h-11 sm:w-10 sm:h-10 rounded-lg bg-[#2A2623] text-white font-mono font-bold hover:bg-white/10 active:scale-95 transition-colors flex items-center justify-center text-lg cursor-pointer lg:bg-white/5 lg:border lg:border-white/10"
                  title="Decrease Days"
                >
                  −
                </button>
                <div className="text-center font-mono">
                  <span className="text-sm sm:text-lg font-bold text-white tracking-wider sm:tracking-widest uppercase">
                    {days} DAY{days > 1 ? "S" : ""}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    playHoverSound();
                    setDays((prev) => Math.min(10, prev + 1));
                  }}
                  aria-label="Increase shoot duration by 1 day"
                  className="w-11 h-11 sm:w-10 sm:h-10 rounded-lg bg-[#2A2623] text-white font-mono font-bold hover:bg-white/10 active:scale-95 transition-colors flex items-center justify-center text-lg cursor-pointer lg:bg-white/5 lg:border lg:border-white/10"
                  title="Increase Days"
                >
                  +
                </button>
              </div>
            </div>

            {/* 02. Project Type */}
            <div className="space-y-2 sm:space-y-3">
              <span className={stepLabel}>
                02 / PROJECT TYPE
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
                {[
                  { id: "mv", label: "MUSIC VIDEO" },
                  { id: "ep", label: "EP VISUALIZER" },
                  { id: "commercial", label: "COMMERCIAL" },
                  { id: "realestate", label: "REAL ESTATE" },
                ].map((item) => {
                  const isSelected = projectType === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => {
                        playHoverSound();
                        setProjectType(item.id as "mv" | "ep" | "commercial" | "realestate");
                      }}
                      className={optionBtn(isSelected)}
                    >
                      <span className="min-w-0 break-words">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 03. Crew & Staffing */}
            <div className="space-y-2 sm:space-y-3">
              <span className={stepLabel}>
                03 / CREW & STAFFING
              </span>
              <div className="grid grid-cols-3 gap-1.5 sm:gap-3">
                {[
                  { id: "minimal", label: "SOLO DP" },
                  { id: "standard", label: "STANDARD CREW" },
                  { id: "full", label: "FULL PRODUCTION" },
                ].map((item) => {
                  const isSelected = crewTier === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => {
                        playHoverSound();
                        setCrewTier(item.id as "minimal" | "standard" | "full");
                      }}
                      className={optionBtn(isSelected)}
                    >
                      <span className="min-w-0 break-words">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 04. Camera Package */}
            <div className="space-y-2 sm:space-y-3">
              <span className={stepLabel}>
                04 / CAMERA PACKAGE
              </span>
              <div className="grid grid-cols-3 gap-1.5 sm:gap-3">
                {[
                  { id: "fx9", label: "SONY FX9" },
                  { id: "red", label: "RED V-RAPTOR" },
                  { id: "arri", label: "ARRI ALEXA LF" },
                ].map((item) => {
                  const isSelected = cameraTier === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => {
                        playHoverSound();
                        setCameraTier(item.id as "fx9" | "red" | "arri");
                      }}
                      className={optionBtn(isSelected)}
                    >
                      <span className="min-w-0 break-words">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 05. Post Production */}
            <div className="space-y-2 sm:space-y-3">
              <span className={stepLabel}>
                05 / POST PRODUCTION
              </span>
              <div className="flex items-center justify-between gap-3 rounded-xl bg-[#1E1B19] p-3 sm:p-5 lg:bg-white/[0.02] lg:border lg:border-white/10">
                <div className="space-y-1 pr-3 sm:pr-4 min-w-0">
                  <span className="font-mono text-[12px] sm:text-[13px] text-white font-semibold uppercase tracking-normal sm:tracking-wider block leading-snug">
                    INCLUDE POST PRODUCTION
                  </span>
                  <span className="text-xs font-sans text-neutral-300 block font-light">
                    Full-production color pass + 3D motion elements.
                  </span>
                </div>
                <button
                  type="button"
                  aria-pressed={vfxTier}
                  aria-label={vfxTier ? "Disable post production add-on" : "Enable post production add-on"}
                  onClick={() => {
                    playHoverSound();
                    setVfxTier(!vfxTier);
                  }}
                  className={`relative h-8 w-14 shrink-0 cursor-pointer rounded-full transition-colors duration-200 ${
                    vfxTier ? "bg-[#E1000F]" : "bg-[#3E3934]"
                  }`}
                >
                  <span
                    aria-hidden
                    className={`absolute top-1 left-1 h-6 w-6 rounded-full bg-[#EDE6DA] shadow transition-transform duration-200 ${
                      vfxTier ? "translate-x-6" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>
            </div>
          </RevealDiv>

          {/* Right Summary & Estimated Budget Panel (Enters from Right) */}
          <RevealDiv
            initial={{ opacity: 0, x: 40 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, margin: "-80px" }}
            transition={{ type: "spring", stiffness: 90, damping: 25, mass: 0.8, restDelta: 0.001 }}
            className="lg:col-span-5 bg-gradient-to-br from-[#B5000C] via-[#7A0008] to-[#3A0004] lg:from-neutral-900 lg:via-neutral-900 lg:to-black p-5 sm:p-10 rounded-2xl border border-[#E1000F]/40 lg:border-neutral-800 space-y-5 sm:space-y-8 min-w-0 flex flex-col justify-between"
          >
            <div className="space-y-5 sm:space-y-8">
              <div className="space-y-1.5 sm:space-y-2">
                <span className="font-mono text-[11px] sm:text-[13px] text-[#EDE6DA]/75 lg:text-[#E1000F] uppercase tracking-[0.1em] sm:tracking-[0.15em] font-semibold block">
                  ESTIMATED PRODUCTION BUDGET
                </span>
                <div className="font-display text-[clamp(2.4rem,11vw,3rem)] sm:text-6xl lg:text-7xl leading-none text-white break-words">
                  ₹{estimatedTotal.toLocaleString("en-IN")}
                </div>
                <span className="text-[11px] sm:text-[13px] font-mono text-[#EDE6DA]/60 lg:text-neutral-400 uppercase tracking-normal sm:tracking-widest block pt-1 leading-relaxed">
                  ESTIMATED DIRECTING & PRODUCTION COST
                </span>
              </div>

              <div className="border-t border-[#EDE6DA]/20 lg:border-neutral-800 pt-4 sm:pt-6 space-y-2.5 sm:space-y-3 font-mono text-[11px] sm:text-[13px]">
                <div className="flex flex-row items-center justify-between gap-3 text-neutral-300">
                  <span className="text-[#EDE6DA]/60 lg:text-neutral-500 uppercase tracking-wider">SHOOT DAYS</span>
                  <span className="font-bold text-white tracking-wide sm:tracking-wider text-right">{days} DAYS</span>
                </div>
                <div className="flex flex-row items-center justify-between gap-3 text-neutral-300">
                  <span className="text-[#EDE6DA]/60 lg:text-neutral-500 uppercase tracking-wider">CAMERA PACKAGE</span>
                  <span className="font-bold text-white tracking-wide sm:tracking-wider uppercase text-right">
                    {cameraTier === "fx9" ? "SONY FX9" : cameraTier === "red" ? "RED V-RAPTOR" : "ARRI ALEXA LF"}
                  </span>
                </div>
                <div className="flex flex-row items-center justify-between gap-3 text-neutral-300">
                  <span className="text-[#EDE6DA]/60 lg:text-neutral-500 uppercase tracking-wider">ON-SET CREW</span>
                  <span className="font-bold text-white tracking-wide sm:tracking-wider uppercase text-right">
                    {crewTier === "minimal" ? "SOLO DP" : crewTier === "standard" ? "STANDARD CREW" : "FULL PRODUCTION"}
                  </span>
                </div>
                <div className="flex flex-row items-center justify-between gap-3 text-neutral-300">
                  <span className="text-[#EDE6DA]/60 lg:text-neutral-500 uppercase tracking-wider">VFX & COLOR</span>
                  <span className="font-bold text-white tracking-wide sm:tracking-wider uppercase text-right">
                    {vfxTier ? "INCLUDED" : "NONE"}
                  </span>
                </div>
              </div>
            </div>

            <button
              onClick={handleApplyToQuote}
              onMouseEnter={playHoverSound}
              className="mt-1 sm:mt-8 w-full min-h-[46px] sm:min-h-[52px] py-3 sm:py-4 px-4 sm:px-8 rounded-2xl sm:rounded-full bg-[#EDE6DA] hover:bg-[#F6F2EB] text-[#0B0A0A] font-mono text-[11px] sm:text-[13px] leading-snug font-bold uppercase tracking-normal sm:tracking-widest flex items-center justify-center gap-2 text-center transition-colors"
            >
              <span>APPLY TO PRODUCTION INQUIRY</span>
              <ArrowRight className="h-4 w-4 shrink-0" />
            </button>
          </RevealDiv>
        </div>
      </div>
    </section>
  );
}