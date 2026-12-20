/* Page routing with the URL hash (#/orders, #/orders/12, #/calendar/2026-12-22 …). */

export type Route = "dashboard" | "orders" | "inbox" | "calendar" | "equipment" | "videos" | "rates";

export const ROUTES: readonly Route[] = ["dashboard", "orders", "inbox", "calendar", "equipment", "videos", "rates"];

export type ToastFn = (text: string, kind?: "ok" | "error") => void;

export function readRoute(): { route: Route; param: string | null } {
  const [, page = "", param = null] = window.location.hash.replace(/^#/, "").split("/");
  const route = (ROUTES as readonly string[]).includes(page) ? (page as Route) : "dashboard";
  return { route, param };
}

export function go(route: Route, param?: string | number) {
  window.location.hash = `/${route}${param !== undefined ? `/${param}` : ""}`;
}
