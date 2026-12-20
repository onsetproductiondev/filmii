/* Navy (dark) / soft white (light) theme, remembered in this browser. */

import { useCallback, useState } from "react";

export type Theme = "dark" | "light";
const KEY = "onset_admin_theme";

export function readTheme(): Theme {
  try {
    return localStorage.getItem(KEY) === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#0f172a" : "#ffffff");
}

export function useTheme() {
  const [theme, setThemeState] = useState<Theme>(readTheme);
  const setTheme = useCallback((next: Theme) => {
    setThemeState(next);
    applyTheme(next);
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // Private mode: theme still changes for this visit
    }
  }, []);
  return { theme, setTheme };
}
