/* =============================================================
 * GEAR SPEC TAGS — "Full frame · 4K 120p" → ["Full frame", "4K 120p"]
 *
 * Any of these separate two tags, so no special keyboard is needed:
 *   ·  •  |  ,  ;
 *   a dot, colon or dash WITH spaces around it:  " . "  " : "  " - "
 * A dot or slash without spaces stays inside the tag, so "4.5K", "T1.5"
 * and "f/1.8" work.
 *
 * Used by the website (to draw the tags) and the admin panel
 * (to tidy the text into "A · B" when saving).
 * ============================================================= */

const SEPARATOR = /\s*[·•|,;]\s*|\s+[.:\-–—]\s+/;

export function splitSpec(spec: string): string[] {
  return spec
    .split(SEPARATOR)
    .map((part) => part.trim())
    .filter(Boolean);
}

/** "Full frame . 4K 120p" → "Full frame · 4K 120p" */
export function normalizeSpec(spec: string): string {
  return splitSpec(spec).join(" · ");
}
