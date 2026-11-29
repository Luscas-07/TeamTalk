"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { setTopBarColor, topBarColor } from "@/lib/system-bars";
import { dictionaries, isLocale, type Dictionary, type Locale } from "@/lib/i18n";

export type ThemePref = "light" | "dark" | "system";

interface Prefs {
  locale: Locale;
  t: Dictionary;
  setLocale: (l: Locale) => void;
  theme: ThemePref;
  setTheme: (t: ThemePref) => void;
}

const Ctx = createContext<Prefs | null>(null);

const read = (k: string) => {
  try { return localStorage.getItem(k); } catch { return null; }
};
const write = (k: string, v: string) => {
  try { localStorage.setItem(k, v); } catch { /* ignore */ }
};

function applyTheme(theme: ThemePref) {
  const dark = theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  return dark;
}

export function PreferencesProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("pt-BR");
  const [theme, setThemeState] = useState<ThemePref>("light");
  const [isDark, setIsDark] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    const l = read("tt-locale");
    const th = read("tt-theme");
    // Sincroniza com preferências salvas no navegador após a hidratação.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (isLocale(l)) setLocaleState(l);
    if (th === "light" || th === "dark" || th === "system") setThemeState(th);
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  useEffect(() => {
    // Tema aplicado no DOM; o estado só alimenta a cor da barra de status.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsDark(applyTheme(theme));
    if (theme !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const fn = () => setIsDark(applyTheme("system"));
    mq.addEventListener("change", fn);
    return () => mq.removeEventListener("change", fn);
  }, [theme]);

  // Barra de status do celular acompanha o topo da tela atual (tema + rota).
  useEffect(() => {
    setTopBarColor(topBarColor(pathname ?? "/", isDark));
  }, [pathname, isDark]);

  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l);
    write("tt-locale", l);
  }, []);
  const setTheme = useCallback((th: ThemePref) => {
    setThemeState(th);
    write("tt-theme", th);
  }, []);

  const value = useMemo(() => ({ locale, t: dictionaries[locale], setLocale, theme, setTheme }), [locale, setLocale, theme, setTheme]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function usePrefs() {
  const v = useContext(Ctx);
  if (!v) throw new Error("usePrefs fora do PreferencesProvider");
  return v;
}

export const useT = () => usePrefs().t;
