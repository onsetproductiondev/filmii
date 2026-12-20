/* =============================================================
 * Sends what the visitor does to the studio's own database
 * (public Worker → Cloudflare D1). Nothing goes to a third party.
 *
 *   sendEnquiry()  → the rental cart becomes an order in the
 *                    admin panel (Orders), with name, email,
 *                    city and the gear list. Prices are added by
 *                    the server from the database.
 *   sendMessage()  → the contact form or the "Request equipment"
 *                    popup becomes a message in the admin Inbox.
 *   trackEvent()   → counts a page view or a "Rent to cart" press
 *                    for the dashboard. No cookies, no personal data.
 *
 * `keepalive` lets the request finish even while the browser is
 * switching to the phone dialer or WhatsApp.
 * On `npm run dev` there's no Worker, so these just fail quietly.
 * ============================================================= */

import type { EnquiryRequest, TrackEvent } from "../../shared/enquiries";
import type { MessageRequest } from "../../shared/messages";

export function sendEnquiry(enquiry: EnquiryRequest): Promise<boolean> {
  return fetch("/api/enquiries", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(enquiry),
    keepalive: true,
  })
    .then((res) => {
      if (!res.ok) console.warn(`[order] Not saved (${res.status})`);
      return res.ok;
    })
    .catch((err) => {
      console.warn("[order] Not saved", err);
      return false;
    });
}

export function sendMessage(message: MessageRequest): Promise<boolean> {
  return fetch("/api/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(message),
    keepalive: true,
  })
    .then((res) => {
      if (!res.ok) console.warn(`[message] Not saved (${res.status})`);
      return res.ok;
    })
    .catch((err) => {
      console.warn("[message] Not saved", err);
      return false;
    });
}

export function trackEvent(event: TrackEvent): void {
  void fetch("/api/track", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(event),
    keepalive: true,
  }).catch(() => {
    // Analytics must never break the page
  });
}
