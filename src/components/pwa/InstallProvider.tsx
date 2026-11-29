"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

type Platform = "ios" | "android" | "desktop";
type InstallPrompt = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};
type InstallContext = {
  canPrompt: boolean;
  isInstalled: boolean;
  platform: Platform;
  requestInstall: () => Promise<boolean>;
};

const Context = createContext<InstallContext | null>(null);

export function InstallProvider({ children }: { children: React.ReactNode }) {
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [isInstalled, setInstalled] = useState(false);
  const [platform, setPlatform] = useState<Platform>("desktop");

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)");
    const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setInstalled(standalone.matches || iosStandalone);
    const ua = navigator.userAgent;
    const isIos = /iPad|iPhone|iPod/i.test(ua) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    setPlatform(isIos ? "ios" : /Android/i.test(ua) ? "android" : "desktop");

    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPrompt);
    };
    const onInstalled = () => {
      setInstalled(true);
      setPrompt(null);
    };
    const onDisplayChange = () => {
      setInstalled(standalone.matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    standalone.addEventListener("change", onDisplayChange);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
      standalone.removeEventListener("change", onDisplayChange);
    };
  }, []);

  const requestInstall = useCallback(async () => {
    if (!prompt) return false;
    setPrompt(null); // Browser permits only one use of the event.
    try {
      await prompt.prompt();
      const choice = await prompt.userChoice;
      return choice.outcome === "accepted";
    } catch {
      return false;
    }
  }, [prompt]);

  const value = useMemo(() => ({
    canPrompt: !!prompt && !isInstalled, isInstalled, platform, requestInstall,
  }), [prompt, isInstalled, platform, requestInstall]);

  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useInstall() {
  const ctx = useContext(Context);
  if (!ctx) throw new Error("useInstall deve estar dentro de InstallProvider");
  return ctx;
}
