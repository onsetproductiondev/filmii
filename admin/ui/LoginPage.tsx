/* =============================================================
 * Login screen. Shown whenever there's no valid session.
 * ============================================================= */

import { useState, type FormEvent } from "react";
import { LogIn } from "lucide-react";
import { api, ApiError } from "./api";
import { ThemeToggle } from "./components";
import type { Theme } from "./theme";

type Props = {
  notice?: string | null;
  onLoggedIn: () => void;
  theme: Theme;
  setTheme: (t: Theme) => void;
};

export default function LoginPage({ notice, onLoggedIn, theme, setTheme }: Props) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!email.trim() || !password) {
      setError("Enter your email and password.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.login({ email, password });
      setPassword("");
      onLoggedIn();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't log in. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-screen">
      <form className="card login-card" onSubmit={onSubmit} noValidate>
        <div className="brand">
          <span className="brand-mark" aria-hidden>
            OP
          </span>
          <span className="brand-text">
            <strong>Onset Production</strong>
            <span>Admin</span>
          </span>
        </div>
        <div>
          <h1>Sign in</h1>
          <p className="muted" style={{ marginTop: 4, fontSize: "0.875rem" }}>
            {notice && !error ? notice : "Manage orders, equipment and rates."}
          </p>
        </div>
        <div className="field">
          <label className="label" htmlFor="login-email">
            Email
          </label>
          <input
            id="login-email"
            className="input"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoFocus
          />
        </div>
        <div className="field">
          <label className="label" htmlFor="login-password">
            Password
          </label>
          <input
            id="login-password"
            className="input"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        {error && (
          <p className="form-message" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn primary block" disabled={busy} style={{ minHeight: 40 }}>
          <LogIn />
          {busy ? "Signing in…" : "Sign in"}
        </button>
        <ThemeToggle theme={theme} setTheme={setTheme} />
      </form>
    </main>
  );
}
