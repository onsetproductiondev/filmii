/* =============================================================
 * Sends a rental lead (name, email, city, gear list) to Netlify
 * Forms. Netlify then emails it to you (set up once in the Netlify
 * dashboard: Forms → Form notifications → Email notification).
 *
 * No database: nothing is stored on this site. When a database is
 * added later, save the lead here as well.
 *
 * `keepalive` lets the request finish even while the browser is
 * switching to the phone dialer or WhatsApp.
 * ============================================================= */

import { LEAD_FORM_NAME } from "@/lib/contact-config";

export function sendLead(fields: Record<string, string>) {
  const body = new URLSearchParams({ "form-name": LEAD_FORM_NAME, ...fields }).toString();

  return fetch("/__forms.html", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
    keepalive: true,
  })
    .then((res) => {
      // On `npm run dev` this fails (Netlify Forms only works on the live site); that's expected
      if (!res.ok) console.warn(`[lead] Form not sent (${res.status}). Netlify Forms only works on the deployed site.`);
      return res.ok;
    })
    .catch((err) => {
      console.warn("[lead] Form not sent", err);
      return false;
    });
}