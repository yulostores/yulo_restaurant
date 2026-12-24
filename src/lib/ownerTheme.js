// The owner portal's redesigned look (src/styles/owner-theme.css) and its light/dark choice.
//
// The look is switched on by putting `owner-ui` (and `data-theme`) on <html> while an owner
// screen is mounted — on <html> rather than a wrapper so dialogs and dropdowns, which Radix
// renders at the end of <body>, are themed as well. The customer menu and the staff apps
// never mount it, so they keep their own look. index.html applies the same classes before
// the first paint on owner paths, so a reload never flashes the old theme.

import { useCallback, useEffect, useSyncExternalStore } from "react";

const THEME_KEY = "yulo-theme"; // the key the design itself uses
const listeners = new Set();

function readStored() {
  try {
    const t = window.localStorage.getItem(THEME_KEY);
    if (t === "dark" || t === "light") return t;
  } catch {
    // Storage blocked — fall through to the system preference.
  }
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

let current = typeof window === "undefined" ? "light" : readStored();

export function getOwnerTheme() {
  return current;
}

export function setOwnerTheme(next) {
  current = next === "dark" ? "dark" : "light";
  try {
    window.localStorage.setItem(THEME_KEY, current);
  } catch {
    // Not persisted in private mode; still applies for this visit.
  }
  if (document.documentElement.classList.contains("owner-ui")) {
    document.documentElement.setAttribute("data-theme", current);
  }
  listeners.forEach((fn) => fn());
}

const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/** The current theme and a toggle, for the top bar's sun/moon button. */
export function useOwnerThemeChoice() {
  const theme = useSyncExternalStore(subscribe, getOwnerTheme, () => "light");
  const toggle = useCallback(() => setOwnerTheme(theme === "dark" ? "light" : "dark"), [theme]);
  return { theme, toggle };
}

/** Turns the redesigned look on while the calling screen is mounted. */
export function useOwnerUi() {
  useEffect(() => {
    const html = document.documentElement;
    html.classList.add("owner-ui");
    html.setAttribute("data-theme", current);
    return () => {
      html.classList.remove("owner-ui");
      html.removeAttribute("data-theme");
    };
  }, []);
}
