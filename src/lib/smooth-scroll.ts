/* =============================================================
 * Shared handle to the page's smooth-scroll engine (Lenis).
 *
 * <SmoothScroll /> creates it once and registers it here, so other
 * code (like the popup scroll lock) can pause / resume it without
 * importing the component.
 * ============================================================= */

import type Lenis from "lenis";

let instance: Lenis | null = null;

export function setLenis(lenis: Lenis | null) {
  instance = lenis;
}

export function getLenis(): Lenis | null {
  return instance;
}