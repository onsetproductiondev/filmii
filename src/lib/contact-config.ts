/* =============================================================
 * STUDIO CONTACT DETAILS (one place for every call / WhatsApp link)
 *
 * HOW TO WRITE THE PHONE NUMBER
 *   display  – how it looks on screen. Any spacing you like.
 *              "+91 98765 43210"
 *   tel      – used for the "Call" button (tel: link).
 *              "+" then country code then number. No spaces,
 *              no dashes, no leading 0.   →  "+919876543210"
 *   whatsapp – used for the WhatsApp button (wa.me link).
 *              Country code then number, DIGITS ONLY.
 *              No "+", no spaces, no leading 0. → "919876543210"
 *
 * ⚠️ Replace the sample numbers below with the studio's real ones.
 * ============================================================= */

export interface CallLine {
  /** Shown above the number, e.g. "Rentals desk" */
  label: string;
  display: string;
  tel: string;
}

/** Numbers shown in "Directly enquire". The FIRST one is also used by the cart's Call button. */
export const CALL_LINES: CallLine[] = [
  { label: "Rentals desk", display: "+91 98765 43210", tel: "+919876543210" },
  // Add a second number if you have one:
  // { label: "Studio manager", display: "+91 91234 56789", tel: "+919123456789" },
];

/** WhatsApp number: country code + number, digits only */
export const WHATSAPP_NUMBER = "917851806086"; // +91 78518 06086

export const STUDIO_NAME = "Onset Production";

/** Netlify form name. Must match the form in /public/__forms.html */
export const LEAD_FORM_NAME = "rental-cart";