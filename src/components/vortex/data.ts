// Turns a work category into the cards shown in the Vortex.
// Projects are edited in the admin panel (Videos → Work cards), not here.
import type { WorkCategory, WorkItem } from "@/data/work";

export type CardLayout = "band" | "side" | "full";

export interface Campaign {
  id: string;
  brand: string;
  title: string;
  /** Text printed on the card; "\n" breaks lines. */
  line: string;
  year: string;
  role: string;
  channels: string;
  text: string;
  stats: [string, string][];
  color: string;
  ink: string;
  layout: CardLayout;
  img: string;
  /** Vertical focus of the photo (0 = top, 1 = bottom). */
  fy?: number;
  link?: string;
  video?: string;
  /** "Coming soon" filler card: shown in the tunnel, never opened. */
  ghost?: boolean;
}

export const STUDIO = "Onset Production";
export const TAGLINE = "Film production & cinema gear rental";
export const EMAIL = "create@onsetproduction.com";
export const ABOUT =
  "Music videos, EP visuals and brand films, shot, graded and delivered in-house. Got an idea? Drop us a line.";
export const LINKS: [string, string][] = [
  ["Instagram", "#"],
  ["YouTube", "#"],
  ["Vimeo", "#"],
];

/** Onset palette, used in turn when a project has no `accent`. */
const PALETTE = ["#D92323", "#EFECE6", "#15803D", "#1D4ED8", "#5B21B6"];
const LAYOUTS: CardLayout[] = ["band", "side", "full"];
/** The tunnel needs some depth; short categories are topped up with "coming soon" cards. */
const MIN_CARDS = 8;

/** Dark or light text, whichever reads better on the card colour. */
function inkFor(hex: string) {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.replace(/(.)/g, "$1$1") : h, 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.35 ? "#0A0A0A" : "#EDE6DA";
}

/** "Into the White" -> "Into the\nWhite": two balanced lines for the card. */
function twoLines(s: string) {
  const words = s.trim().split(/\s+/);
  if (words.length < 2) return s;
  let best = 1;
  let diff = Infinity;
  for (let i = 1; i < words.length; i++) {
    const d = Math.abs(words.slice(0, i).join(" ").length - words.slice(i).join(" ").length);
    if (d < diff) {
      diff = d;
      best = i;
    }
  }
  return `${words.slice(0, best).join(" ")}\n${words.slice(best).join(" ")}`;
}

function fromItem(it: WorkItem, i: number, category: WorkCategory): Campaign {
  const color = it.accent ?? PALETTE[i % PALETTE.length]!;
  const year = it.year ?? it.subtitle.match(/\b(19|20)\d{2}\b/)?.[0] ?? "";
  return {
    id: it.id,
    brand: it.client ?? it.title,
    title: it.headline ?? it.subtitle,
    line: twoLines(it.title),
    year,
    role: it.role ?? "Production",
    channels: it.channels ?? category.title,
    text: it.description ?? category.tagline,
    stats: (it.stats ?? []).slice(0, 2).map((s) => [s.value, s.label] as [string, string]),
    color,
    ink: inkFor(color),
    layout: LAYOUTS[i % LAYOUTS.length]!,
    img: it.posterSrc ?? "",
    fy: 0.4,
    link: it.link,
    video: it.videoSrc,
  };
}

function ghost(i: number): Campaign {
  return {
    id: `ghost-${i}`,
    brand: "Coming soon",
    title: "New work in the edit",
    line: "Coming\nsoon",
    year: "",
    role: "",
    channels: "",
    text: "",
    stats: [],
    color: i % 2 ? "#141414" : "#1C1C1C",
    ink: "#EDE6DA",
    layout: "band",
    img: "",
    ghost: true,
  };
}

export function campaignsFor(category: WorkCategory): Campaign[] {
  const real = category.items.map((it, i) => fromItem(it, i, category));
  const out = [...real];
  for (let i = real.length; i < MIN_CARDS; i++) out.push(ghost(i));
  return out;
}