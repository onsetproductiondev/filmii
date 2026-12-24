"use client";

/* =============================================================
 * HEAVY SMOOTH SCROLL (Lenis)
 *
 * Gives the page the slow, weighted "glide" feel: the mouse wheel
 * sets a target and the page eases towards it instead of jumping.
 *
 *  - Real window scroll is used underneath, so every existing
 *    scroll effect (framer-motion useScroll, sticky sections, the
 *    work wheel, the hero reveal) keeps working unchanged.
 *  - Phones / tablets keep their native touch scrolling (no lag).
 *  - Turned off for people who ask for reduced motion.
 *  - Paused while a popup is open (see lib/scroll-lock.ts), and the
 *    wheel always scrolls popups / drawers natively.
 *  - Code that calls window.scrollTo / scrollIntoView with
 *    behavior "smooth", and in-page "#section" links, are sent
 *    through Lenis so they glide with the same heavy feel instead
 *    of fighting it.
 *
 * TUNE THE FEEL HERE ↓
 * ============================================================= */

import Lenis from "lenis";
import { useEffect, useLayoutEffect } from "react";
import { getLenis, setLenis } from "@/lib/smooth-scroll";

/** 0–1. Lower = heavier, longer glide. (Lenis default is 0.1) */
const LERP = 0.07;
/** How far one wheel notch travels. Below 1 = heavier. */
const WHEEL_MULTIPLIER = 0.9;
/** Seconds for button / link jumps (Back to top, nav links…) */
const JUMP_DURATION = 1.5;
/** Ease-out curve for those jumps: fast start, long soft landing */
const easeOutExpo = (t: number) => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t));

const CSS = `
html.lenis, html.lenis body { height: auto; }
.lenis.lenis-smooth iframe { pointer-events: none; }
[aria-modal="true"], [data-lenis-prevent] { overscroll-behavior: contain; }
`;

export default function SmoothScroll() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const lenis = new Lenis({
      lerp: LERP,
      wheelMultiplier: WHEEL_MULTIPLIER,
      smoothWheel: true,
      syncTouch: false, // keep native touch scrolling on phones
      autoRaf: true,
      // Popups, drawers and menus scroll natively under the wheel
      // (add data-lenis-prevent to any other element that needs its own scrollbar)
      prevent: (node) => node.getAttribute("aria-modal") === "true",
    });
    setLenis(lenis);

    // If a popup was already open when this mounted
    if (document.documentElement.style.overflow === "hidden") lenis.stop();

    const jump = (target: number | HTMLElement) =>
      lenis.scrollTo(target, { duration: JUMP_DURATION, easing: easeOutExpo });

    /* --- window.scrollTo({ behavior: "smooth" }) → Lenis --- */
    const nativeScrollTo = window.scrollTo;
    const patchedScrollTo = function (this: Window, ...args: unknown[]) {
      const opts = args[0];
      if (opts && typeof opts === "object" && (opts as ScrollToOptions).behavior === "smooth" && !lenis.isStopped) {
        const top = (opts as ScrollToOptions).top;
        jump(typeof top === "number" ? top : window.scrollY);
        return;
      }
      return (nativeScrollTo as (...a: unknown[]) => void).apply(window, args);
    } as typeof window.scrollTo;
    window.scrollTo = patchedScrollTo;

    /* --- el.scrollIntoView({ behavior: "smooth" }) → Lenis (page-level only) --- */
    const nativeIntoView = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (this: Element, arg?: boolean | ScrollIntoViewOptions) {
      const smooth = typeof arg === "object" && arg?.behavior === "smooth";
      const inPopup = this.closest('[aria-modal="true"]');
      if (smooth && !inPopup && !lenis.isStopped && this instanceof HTMLElement) {
        jump(this);
        return;
      }
      return nativeIntoView.call(this, arg);
    };

    /* --- plain <a href="#section"> links → Lenis --- */
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!link || link.target === "_blank") return;
      const url = new URL(link.href, window.location.href);
      if (!url.hash || url.pathname !== window.location.pathname || url.host !== window.location.host) return;
      const el = document.getElementById(decodeURIComponent(url.hash.slice(1)));
      if (!el || lenis.isStopped) return;
      e.preventDefault();
      jump(el);
      history.replaceState(null, "", url.hash);
    };
    // window listener runs after React's own handlers, so links that already
    // handle the click themselves (e.preventDefault) are left alone
    window.addEventListener("click", onClick);

    return () => {
      window.removeEventListener("click", onClick);
      window.scrollTo = nativeScrollTo;
      Element.prototype.scrollIntoView = nativeIntoView;
      setLenis(null);
      lenis.destroy();
    };
  }, []);

  // Leaving the page: stop gliding BEFORE the next page is shown. Otherwise the last bit of the
  // glide lands on the new page and scrolls it (the work orbit then opened on the wrong card).
  useLayoutEffect(() => () => getLenis()?.destroy(), []);

  return <style>{CSS}</style>;
}