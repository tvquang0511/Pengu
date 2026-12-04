"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

export type StudioTheme = "dark" | "light";

interface ThemeContextValue {
  theme: StudioTheme;
  toggleTheme: () => void;
  setTheme: (theme: StudioTheme) => void;
}

const STORAGE_KEY = "storycanvas.theme.v1";

const ThemeContext = createContext<ThemeContextValue>({
  theme: "dark",
  toggleTheme: () => undefined,
  setTheme: () => undefined,
});

export function useStudioTheme() {
  return useContext(ThemeContext);
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  // Default to signature "dark" (Warm Darkroom) matching the reference direction
  const [theme, setThemeState] = useState<StudioTheme>("dark");

  const applyDomTheme = useCallback((next: StudioTheme) => {
    const root = document.documentElement;
    if (next === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    root.dataset.theme = next;
  }, []);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY) as StudioTheme | null;
      const initial: StudioTheme =
        saved === "light" || saved === "dark" ? saved : "dark";
      setThemeState(initial);
      applyDomTheme(initial);
    } catch {
      applyDomTheme("dark");
    }
  }, [applyDomTheme]);

  const setTheme = useCallback(
    (next: StudioTheme) => {
      setThemeState(next);
      applyDomTheme(next);
      try {
        window.localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // ignore storage errors
      }
    },
    [applyDomTheme],
  );

  const toggleTheme = useCallback(() => {
    setTheme(theme === "dark" ? "light" : "dark");
  }, [theme, setTheme]);

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}
