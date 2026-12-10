"use client";

import Image from "next/image";
import { useState, type ReactNode } from "react";
import type { WorkItem } from "@/data/work";

/* Card colours used in turn when a project has no `accent` (site theme: red + dark). */
const ACCENTS = ["#D92323", "#EFECE6", "#15803D", "#1D4ED8", "#5B21B6"];

export const pad = (n: number) => String(n).padStart(2, "0");

export function accentFor(item: WorkItem, index: number) {
  return item.accent ?? ACCENTS[index % ACCENTS.length];
}

/** true when the colour is light, so the card text should be dark */
function isLight(hex: string) {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.replace(/./g, (c) => c + c) : h;
  const n = parseInt(full.slice(0, 6), 16);

  if (Number.isNaN(n)) return false;

  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;

  return 0.299 * r + 0.587 * g + 0.114 * b > 170;
}

interface CaseCardProps {
  item: WorkItem;
  index: number;
  /** replaces the picture area (used for the video player in the detail view) */
  media?: ReactNode;
  /** extra layer on top of the picture area (e.g. a play button) */
  overlay?: ReactNode;
  /** image `sizes` hint */
  sizes?: string;
}

/**
 * The card face. Everything is sized in `em`, so the parent only sets `font-size`
 * and the whole card (text, padding, corners) scales with it.
 */
export default function CaseCard({ item, index, media, overlay, sizes = "400px" }: CaseCardProps) {
  const [broken, setBroken] = useState(false);
  const bg = accentFor(item, index);
  const light = isLight(bg);
  const fg = light ? "#0B0B0B" : "#FFFFFF";
  const headline = item.headline ?? item.title;
  const client = item.client ?? item.subtitle.split("·")[0]?.trim();

  return (
    <div
      className="relative flex h-full w-full flex-col overflow-hidden rounded-[0.9em] p-[0.65em] shadow-[0_1.6em_3em_-1.2em_rgba(0,0,0,0.85)]"
      style={{
        background: bg,
        color: fg,
        border: `1px solid ${light ? "rgba(0,0,0,0.08)" : "rgba(255,255,255,0.12)"}`,
      }}
    >
      <div className="flex items-start justify-between gap-[0.6em]">
        <span className="line-clamp-2 font-display text-[2.15em] uppercase leading-[0.88] tracking-wide">
          {headline}
        </span>
        <span className="mt-[0.35em] flex max-w-[45%] shrink-0 items-center gap-[0.35em] text-[0.68em] font-semibold uppercase tracking-wider">
          <span className="size-[0.85em] shrink-0 rounded-full border-[0.2em] border-current" />
          <span className="truncate">{client}</span>
        </span>
      </div>

      <div
        className="relative mt-[0.55em] min-h-0 flex-1 overflow-hidden rounded-[0.55em]"
        style={{ background: light ? "#151515" : "rgba(0,0,0,0.38)" }}
      >
        {media ??
          (item.posterSrc && !broken ? (
            <Image
              src={item.posterSrc}
              alt=""
              fill
              sizes={sizes}
              loading="eager"
              draggable={false}
              onError={() => setBroken(true)}
              className="object-cover"
            />
          ) : (
            <KineticPlaceholder index={index} />
          ))}

        {/* small "frame" marks, like a viewfinder */}
        <span className="pointer-events-none absolute left-[0.5em] top-[0.5em] size-[0.8em] border-l-2 border-t-2 border-white/50" />
        <span className="pointer-events-none absolute bottom-[0.5em] right-[0.5em] size-[0.8em] border-b-2 border-r-2 border-white/50" />

        {overlay}
      </div>
    </div>
  );
}

/** Dim "coming soon" card that fills the orbit when a category has only a few projects. */
export function GhostCard({ index }: { index: number }) {
  return (
    <div className="flex h-full w-full flex-col justify-between rounded-[0.9em] border border-dashed border-white/15 bg-[#0F0D10] p-[0.65em] text-white/35">
      <span className="font-display text-[1.6em] uppercase leading-none tracking-wide">Coming soon</span>
      <span className="font-mono text-[0.6em] uppercase tracking-[0.25em]">Onset / {pad(index + 1)}</span>
    </div>
  );
}

/** Shown when a project has no poster (or it failed to load): a moving "on set" monitor, no broken icons. */
function KineticPlaceholder({ index }: { index: number }) {
  return (
    <div className="absolute inset-0 overflow-hidden bg-[linear-gradient(160deg,#1c1c1f,#070708)]">
      <div className="card-kinetic absolute -inset-1/2 bg-[radial-gradient(circle_at_center,rgba(229,9,20,0.5),transparent_45%)]" />
      <div className="absolute inset-0 bg-[repeating-linear-gradient(0deg,rgba(255,255,255,0.035)_0_1px,transparent_1px_4px)]" />
      <span className="absolute left-[0.7em] top-[0.6em] flex items-center gap-[0.35em] font-mono text-[0.55em] font-semibold tracking-[0.2em] text-white/85">
        <span className="card-rec size-[0.7em] rounded-full bg-[#E50914]" /> REC
      </span>
      <span className="absolute inset-x-0 top-1/2 -translate-y-1/2 text-center font-display text-[2.2em] uppercase leading-none tracking-wide text-white/90">
        Onset
      </span>
      <span className="absolute inset-x-0 bottom-[0.6em] text-center font-mono text-[0.55em] tracking-[0.25em] text-white/55">
        TAKE {pad(index + 1)} · 00:00:{pad((index * 7) % 60)}
      </span>
    </div>
  );
}