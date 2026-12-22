/* =============================================================
 * Admin panel shell:
 *   - login state
 *   - sidebar (desktop) / top bar + slide-in menu (tablet, phone)
 *   - theme toggle (navy dark / soft white), remembered per browser
 *   - simple page routing with the URL hash (#/orders, #/equipment …)
 *   - toast messages
 * ============================================================= */

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  AlertCircle,
  Calculator,
  CalendarDays,
  CheckCircle2,
  Clapperboard,
  ExternalLink,
  Inbox,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Package,
  ShoppingBag,
  Sun,
  X,
} from "lucide-react";
import type { MeResponse } from "../../shared/admin-api";
import { api, ApiError } from "./api";
import { useTheme } from "./theme";
import { ThemeToggle } from "./components";
import { readRoute, type Route, type ToastFn } from "./router";
import LoginPage from "./LoginPage";
import DashboardPage from "./DashboardPage";
import OrdersPage from "./OrdersPage";
import GearPage from "./GearPage";
import VideosPage from "./VideosPage";
import RatesPage from "./RatesPage";
import CalendarPage from "./CalendarPage";
import InboxPage from "./InboxPage";

type Toast = { id: number; text: string; kind: "ok" | "error" };
type State =
  | { kind: "loading" }
  | { kind: "login"; notice: string | null }
  | { kind: "ready"; me: MeResponse }
  | { kind: "error"; message: string };

/* ---------- Routing ---------- */

const NAV: { route: Route; label: string; icon: ReactNode }[] = [
  { route: "dashboard", label: "Dashboard", icon: <LayoutDashboard /> },
  { route: "orders", label: "Orders", icon: <ShoppingBag /> },
  { route: "inbox", label: "Inbox", icon: <Inbox /> },
  { route: "calendar", label: "Calendar", icon: <CalendarDays /> },
  { route: "equipment", label: "Equipment", icon: <Package /> },
  { route: "videos", label: "Videos", icon: <Clapperboard /> },
  { route: "rates", label: "Production rates", icon: <Calculator /> },
];

function useRoute() {
  const [current, setCurrent] = useState(readRoute);
  useEffect(() => {
    const onHash = () => {
      setCurrent(readRoute());
      window.scrollTo({ top: 0 });
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  return current;
}

function Brand({ studioName }: { studioName: string }) {
  const initials = studioName
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2);
  return (
    <a className="brand" href="#/dashboard">
      <span className="brand-mark" aria-hidden>
        {initials || "OP"}
      </span>
      <span className="brand-text">
        <strong>{studioName}</strong>
        <span>Admin</span>
      </span>
    </a>
  );
}

/* ---------- App ---------- */

export default function App() {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [toast, setToast] = useState<Toast | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [newOrders, setNewOrders] = useState(0);
  const [newMessages, setNewMessages] = useState(0);
  const toastTimer = useRef<number | undefined>(undefined);
  const { theme, setTheme } = useTheme();
  const { route, param } = useRoute();

  const loadMe = useCallback(() => {
    api
      .me()
      .then((me) => setState({ kind: "ready", me }))
      .catch((err: unknown) => {
        if (err instanceof ApiError && err.status === 401) {
          setState({ kind: "login", notice: err.message === "Not logged in" ? null : err.message });
        } else {
          setState({ kind: "error", message: err instanceof Error ? err.message : "Couldn't open the admin panel." });
        }
      });
  }, []);

  useEffect(loadMe, [loadMe]);

  // Close the phone menu whenever the page changes
  useEffect(() => setMenuOpen(false), [route]);

  // Count of new orders for the sidebar badge (refreshes every 2 minutes)
  const refreshBadge = useCallback(() => {
    api
      .listEnquiries("new")
      .then((list) => setNewOrders(list.length))
      .catch(() => {});
    api
      .listMessages("new")
      .then((list) => setNewMessages(list.length))
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (state.kind !== "ready") return;
    refreshBadge();
    const timer = window.setInterval(refreshBadge, 120_000);
    return () => window.clearInterval(timer);
  }, [state.kind, refreshBadge]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  const showToast = useCallback((text: string, kind: "ok" | "error" = "ok") => {
    window.clearTimeout(toastTimer.current);
    setToast({ id: Date.now(), text, kind });
    toastTimer.current = window.setTimeout(() => setToast(null), kind === "error" ? 6000 : 3000);
  }, []);

  /* When any request finds the session expired, go back to the login screen */
  const onToast: ToastFn = useCallback(
    (text, kind = "ok") => {
      if (kind === "error" && /log in again|expired|Not logged in/i.test(text)) {
        setState({ kind: "login", notice: "Your login has expired. Please log in again." });
        return;
      }
      showToast(text, kind);
    },
    [showToast],
  );

  async function logout() {
    try {
      await api.logout();
    } finally {
      setState({ kind: "login", notice: "You are logged out." });
    }
  }

  if (state.kind === "loading") return <main className="center">Loading…</main>;
  if (state.kind === "login") return <LoginPage notice={state.notice} onLoggedIn={loadMe} theme={theme} setTheme={setTheme} />;
  if (state.kind === "error") {
    return (
      <main className="login-screen">
        <div className="card login-card">
          <h1>Admin</h1>
          <p className="muted">{state.message}</p>
          <button className="btn primary" onClick={() => window.location.reload()}>
            Reload
          </button>
        </div>
      </main>
    );
  }

  const { me } = state;
  const current = NAV.find((n) => n.route === route) ?? NAV[0]!;

  let page: ReactNode;
  switch (route) {
    case "orders":
      page = <OrdersPage openId={param ? Number(param) : null} onToast={onToast} onChanged={refreshBadge} />;
      break;
    case "inbox":
      page = <InboxPage openId={param ? Number(param) : null} onToast={onToast} onChanged={refreshBadge} />;
      break;
    case "calendar":
      page = <CalendarPage key={param ?? "calendar"} initialDay={param} onToast={onToast} />;
      break;
    case "equipment":
      page = <GearPage publicSiteUrl={me.publicSiteUrl} onToast={onToast} />;
      break;
    case "videos":
      page = <VideosPage publicSiteUrl={me.publicSiteUrl} onToast={onToast} />;
      break;
    case "rates":
      page = <RatesPage onToast={onToast} />;
      break;
    default:
      page = <DashboardPage publicSiteUrl={me.publicSiteUrl} onToast={onToast} />;
  }

  return (
    <div className="shell">
      {/* Tablet / phone top bar */}
      <header className="topbar">
        <button className="btn icon ghost" onClick={() => setMenuOpen(true)} aria-label="Open menu" aria-expanded={menuOpen} aria-controls="sidebar">
          <Menu />
        </button>
        <span className="topbar-title">{current.label}</span>
        <button
          className="btn icon ghost"
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          aria-label={theme === "dark" ? "Switch to light theme" : "Switch to navy theme"}
        >
          {theme === "dark" ? <Sun /> : <Moon />}
        </button>
      </header>

      <div className={`scrim ${menuOpen ? "open" : ""}`} onClick={() => setMenuOpen(false)} aria-hidden />

      <aside id="sidebar" className={`sidebar ${menuOpen ? "open" : ""}`} aria-label="Main menu">
        <div className="sidebar-head">
          <Brand studioName={me.studioName} />
          <button className="btn icon ghost sidebar-close" onClick={() => setMenuOpen(false)} aria-label="Close menu">
            <X />
          </button>
        </div>

        <nav className="nav">
          <div className="nav-label">Manage</div>
          {NAV.map((item) => (
            <a key={item.route} href={`#/${item.route}`} className={`nav-link ${route === item.route ? "active" : ""}`} aria-current={route === item.route ? "page" : undefined}>
              {item.icon}
              {item.label}
              {(() => {
                const n = item.route === "orders" ? newOrders : item.route === "inbox" ? newMessages : 0;
                return n > 0 ? (
                  <span className="nav-badge" aria-label={`${n} new`}>
                    {n > 99 ? "99+" : n}
                  </span>
                ) : null;
              })()}
            </a>
          ))}
          <div className="nav-label">Website</div>
          <a className="nav-link" href={me.publicSiteUrl} target="_blank" rel="noopener noreferrer">
            <ExternalLink />
            View website
          </a>
        </nav>

        <div className="sidebar-foot">
          <ThemeToggle theme={theme} setTheme={setTheme} />
          <div className="account">
            <span className="avatar" aria-hidden>
              {me.email.slice(0, 1)}
            </span>
            <span className="account-text">
              <strong>Admin</strong>
              <span title={me.email}>{me.email}</span>
            </span>
            <button className="btn icon ghost" onClick={() => void logout()} aria-label="Log out" title="Log out">
              <LogOut />
            </button>
          </div>
        </div>
      </aside>

      <div className="main">
        <main className="content">{page}</main>
      </div>

      {toast && (
        <div key={toast.id} className={`toast ${toast.kind}`} role="status">
          {toast.kind === "ok" ? <CheckCircle2 /> : <AlertCircle />}
          {toast.text}
        </div>
      )}
    </div>
  );
}
