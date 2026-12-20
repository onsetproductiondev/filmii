/* =============================================================
 * Admin panel shell: login state, top bar and messages.
 * More pages (Bookings, Work, Settings) are added in later steps.
 * ============================================================= */

import { useCallback, useEffect, useRef, useState } from "react";
import type { MeResponse } from "../../shared/admin-api";
import { api, ApiError } from "./api";
import GearPage from "./GearPage";
import LoginPage from "./LoginPage";

type Toast = { id: number; text: string; kind: "ok" | "error" };
type State =
  | { kind: "loading" }
  | { kind: "login"; notice: string | null }
  | { kind: "ready"; me: MeResponse }
  | { kind: "error"; message: string };

export default function App() {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [toast, setToast] = useState<Toast | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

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

  const showToast = useCallback((text: string, kind: "ok" | "error" = "ok") => {
    window.clearTimeout(toastTimer.current);
    setToast({ id: Date.now(), text, kind });
    toastTimer.current = window.setTimeout(() => setToast(null), kind === "error" ? 6000 : 3000);
  }, []);

  /* When any request finds the session expired, go back to the login screen */
  const onToast = useCallback(
    (text: string, kind: "ok" | "error" = "ok") => {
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

  if (state.kind === "loading") return <main className="center muted">Loading…</main>;
  if (state.kind === "login") return <LoginPage notice={state.notice} onLoggedIn={loadMe} />;
  if (state.kind === "error") {
    return (
      <main className="center">
        <div className="card">
          <h1>Admin</h1>
          <p>{state.message}</p>
          <button className="btn primary" onClick={() => window.location.reload()}>
            Reload
          </button>
        </div>
      </main>
    );
  }

  const { me } = state;
  return (
    <>
      <header className="topbar">
        <div className="brand">
          {me.studioName} <span className="muted">Admin</span>
        </div>
        <nav className="tabs">
          <span className="tab active">Gear</span>
        </nav>
        <div className="who">
          <span className="muted">{me.email}</span>
          <button className="btn ghost" onClick={() => void logout()}>
            Log out
          </button>
        </div>
      </header>

      <main className="page">
        <GearPage publicSiteUrl={me.publicSiteUrl} onToast={onToast} />
      </main>

      {toast && (
        <div key={toast.id} className={`toast ${toast.kind}`} role="status">
          {toast.text}
        </div>
      )}
    </>
  );
}