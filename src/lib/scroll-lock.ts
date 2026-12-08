/* =============================================================
 * Shared page-scroll lock for popups (gear viewer, enquiry form…).
 *
 * Every popup calls lockScroll() when it opens and the function it
 * returns when it closes. The page only scrolls again once ALL open
 * popups have closed, whatever order they close in.
 *
 * (Before, each popup saved and restored the old "overflow" value
 * itself, so one popup could restore "hidden" after another had
 * already unlocked — and the page stayed frozen.)
 * ============================================================= */

let openCount = 0;

export function lockScroll(): () => void {
  openCount += 1;
  document.documentElement.style.overflow = "hidden";

  let released = false;
  return () => {
    if (released) return; // safe to call twice
    released = true;
    openCount = Math.max(0, openCount - 1);
    if (openCount === 0) document.documentElement.style.overflow = "";
  };
}