// Paints one card (photo + headline + brand chip) onto a 1024x640 canvas used as the WebGL texture.
// Typography follows the site: Cabinet Grotesk Medium for headlines and the chip, JetBrains Mono for small labels.
import type { Campaign } from "./data";

const W = 1024;
const H = 640;

type Ctx = CanvasRenderingContext2D;

/** Font stacks from next/font (the CSS variables set on <html> in app/layout.tsx). */
export function siteFonts() {
  const css = typeof document === "undefined" ? null : getComputedStyle(document.documentElement);
  const v = (name: string, fb: string) => css?.getPropertyValue(name).trim() || fb;
  return {
    display: v("--font-cabinet", '"Cabinet Grotesk"') + ", system-ui, sans-serif",
    sans: v("--font-cabinet", '"Cabinet Grotesk"') + ", system-ui, sans-serif",
    mono: v("--font-jetbrains", '"JetBrains Mono"') + ", ui-monospace, monospace",
  };
}

let F = siteFonts();

function rrect(c: Ctx, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}

/** Photo, or a dark "no poster yet" frame in the Onset style. */
function cover(c: Ctx, im: HTMLImageElement | null, it: Campaign, x: number, y: number, w: number, h: number) {
  c.fillStyle = "#0B0B0B";
  c.fillRect(x, y, w, h);
  if (im && im.naturalWidth) {
    const k = Math.max(w / im.naturalWidth, h / im.naturalHeight);
    const iw = im.naturalWidth * k;
    const ih = im.naturalHeight * k;
    c.drawImage(im, x + (w - iw) / 2, y + (h - ih) * (it.fy ?? 0.5), iw, ih);
    return;
  }
  // placeholder: faint scan lines, giant ONSET, REC dot
  c.save();
  c.globalAlpha = 0.07;
  c.fillStyle = "#EDE6DA";
  for (let yy = y; yy < y + h; yy += 6) c.fillRect(x, yy, w, 1);
  c.globalAlpha = 0.09;
  c.font = `900 ${h * 0.62}px ${F.display}`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText("ONSET", x + w / 2, y + h / 2 + h * 0.04);
  c.globalAlpha = 1;
  c.font = `500 20px ${F.mono}`;
  c.textAlign = "left";
  c.fillStyle = "rgba(243,243,240,0.6)";
  c.fillText(it.ghost ? "IN THE EDIT" : "REC", x + 52, y + 40);
  c.fillStyle = "#E1000F";
  c.beginPath();
  c.arc(x + 32, y + 40, 7, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

/** Largest font size (Cabinet Grotesk) at which every line fits the width. */
function fit(c: Ctx, lines: string[], max: number, width: number) {
  let s = max;
  for (; s > 12; s -= 2) {
    c.font = `500 ${s}px ${F.display}`;
    if (lines.every((l) => c.measureText(l).width <= width)) break;
  }
  return s;
}

/**
 * What the small label says and how big it can be inside `width` (dot included).
 * null = no label: the project has no artist and repeating a long title would only crowd the card.
 */
function chipFor(c: Ctx, it: Campaign, max: number, min: number, width: number) {
  let label = (it.artist || it.brand).toUpperCase();
  if (!it.artist) width = Math.min(width, 360);
  const wide = (size: number) => {
    c.font = `500 ${size}px ${F.display}`;
    return c.measureText(label).width + size * 0.84;
  };
  let size = max;
  while (size > min && wide(size) > width) size -= 1;
  if (!it.artist && size < max) return null;
  if (wide(size) > width) {
    while (label.length > 1 && wide(size) > width - size * 0.6) label = label.slice(0, -1).trimEnd();
    label += "…";
  }
  return { label, size, width: wide(size) };
}

/** Artist (or project) name with a coloured dot. */
function chip(c: Ctx, it: Campaign, label: string, x: number, y: number, size: number, ink: string, align: "left" | "right" = "right") {
  c.font = `500 ${size}px ${F.display}`;
  c.letterSpacing = `${size * -0.01}px`;
  c.textAlign = align;
  c.textBaseline = "middle";
  c.fillStyle = ink;
  const tw = c.measureText(label).width;
  const r = size * 0.3;
  const left = align === "right" ? x - tw : x;
  c.fillText(label, align === "right" ? x : x + r * 2 + size * 0.22, y + size * 0.04);
  c.beginPath();
  const cx = align === "right" ? left - r - size * 0.24 : x + r;
  c.arc(cx, y, r, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = it.color;
  c.beginPath();
  c.arc(cx, y, r * 0.42, 0, Math.PI * 2);
  c.fill();
  c.letterSpacing = "0px";
}

/** Where the film plays on the card: the biggest box of the film's own shape, inside a thin coloured edge (0..1 of the card). */
export function filmFrame(ratio: number) {
  const edge = 18;
  const w = Math.min(W - edge * 2, (H - edge * 2) * ratio);
  const h = w / ratio;
  return { x: (W - w) / 2 / W, y: (H - h) / 2 / H, w: w / W, h: h / H };
}

/** `film` = the film is playing on the card: no text, just the coloured edge around the film (value = its width / height). */
export function paintCard(
  it: Campaign,
  im: HTMLImageElement | null,
  canvas: HTMLCanvasElement = document.createElement("canvas"),
  film?: number,
) {
  F = siteFonts();
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext("2d") as Ctx | null;
  if (!c) return canvas;
  c.clearRect(0, 0, W, H);
  c.fillStyle = it.color;
  c.fillRect(0, 0, W, H);
  if (film) {
    const f = filmFrame(film);
    c.save();
    rrect(c, f.x * W, f.y * H, f.w * W, f.h * H, 22);
    c.clip();
    cover(c, im, it, f.x * W, f.y * H, f.w * W, f.h * H);
    c.restore();
    return canvas;
  }
  const lines = it.line.toUpperCase().split("\n");
  const one = lines.length === 1; // a short, one-word title can be bigger
  const m = 30;
  if (it.layout === "band") {
    c.save();
    rrect(c, m, 168, W - m * 2, H - 168 - m, 20);
    c.clip();
    cover(c, im, it, m, 168, W - m * 2, H - 168 - m);
    c.restore();
    // the label gets its space first, the title takes the rest: they can never overlap
    const tag = chipFor(c, it, 40, 24, 400);
    const s = fit(c, lines, one ? 112 : 74, W - m * 2 - 22 - (tag ? tag.width + 36 : 0));
    c.fillStyle = it.ink;
    c.textAlign = "left";
    c.textBaseline = "alphabetic";
    c.letterSpacing = `${s * -0.02}px`;
    const lh = s * 0.9;
    const y0 = 168 / 2 - (lh * lines.length) / 2 + s * 0.78;
    lines.forEach((l, i) => c.fillText(l, m + 12, y0 + i * lh));
    c.letterSpacing = "0px";
    if (tag) chip(c, it, tag.label, W - m - 10, one ? 84 : 64, tag.size, it.ink);
  } else if (it.layout === "side") {
    c.save();
    rrect(c, 250, m, W - 250 - m, H - m * 2, 20);
    c.clip();
    cover(c, im, it, 250, m, W - 250 - m, H - m * 2);
    c.restore();
    c.save();
    c.translate(m + 8, H - m - 4);
    c.rotate(-Math.PI / 2);
    const s = fit(c, lines, one ? 170 : 124, H - m * 2 - 24);
    c.fillStyle = it.ink;
    c.textAlign = "left";
    c.textBaseline = "top";
    c.letterSpacing = `${s * -0.02}px`;
    const lh = s * 0.86;
    lines.forEach((l, i) => c.fillText(l, 0, i * lh));
    c.restore();
    c.letterSpacing = "0px";
    const tag = chipFor(c, it, 34, 22, W - 250 - m - 160);
    if (tag) chip(c, it, tag.label, W - m - 26, m + 44, tag.size, "#EDE6DA");
  } else {
    c.save();
    rrect(c, 18, 18, W - 36, H - 36, 22);
    c.clip();
    cover(c, im, it, 18, 18, W - 36, H - 36);
    const g = c.createLinearGradient(0, H * 0.38, 0, H);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(0,0,0,0.66)");
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
    c.restore();
    const s = fit(c, lines, one ? 120 : 84, W - 116);
    c.fillStyle = "#EDE6DA";
    c.textAlign = "left";
    c.textBaseline = "alphabetic";
    c.letterSpacing = `${s * -0.02}px`;
    const lh = s * 0.9;
    lines.forEach((l, i) => c.fillText(l, 58, H - 62 - (lines.length - 1 - i) * lh));
    c.letterSpacing = "0px";
    const tag = chipFor(c, it, 32, 22, W - 200);
    if (tag) {
      const pw = tag.width + 48;
      c.fillStyle = it.color;
      rrect(c, W - 18 - pw - 22, 40, pw, 54, 27);
      c.fill();
      chip(c, it, tag.label, W - 18 - 44, 67, tag.size, it.ink);
    }
  }
  return canvas;
}