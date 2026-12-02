"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

/**
 * Theme preference (Batch 13): the site ALWAYS starts in light mode.
 *
 * Ahmed asked for light as the permanent starting point, so there is no
 * "system" option and no stored preference: the provider initialises to
 * "light" on every document load, and the toggle (header, dashboard
 * controls, account settings) switches light/dark for the current visit
 * only. A full reload starts light again — by design, not by accident.
 * If he later asks for the choice to be remembered, persistence is a
 * one-line change (localStorage read/write in this file).
 */
export type ThemePreference = "light" | "dark";

type ThemeContextValue = {
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] = useState<ThemePreference>("light");

  useEffect(() => {
    document.documentElement.dataset.theme = preference;
    document.documentElement.dataset.themePreference = preference;
  }, [preference]);

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
  }, []);

  const value = useMemo(() => ({ preference, setPreference }), [preference, setPreference]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useThemePreference() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useThemePreference must be used inside ThemeProvider");
  return context;
}
