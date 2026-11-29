"use client";
import { useEffect } from "react";
import { PreferencesProvider } from "./PreferencesProvider";
import { ToastProvider } from "./ToastProvider";
import { SessionProvider } from "./SessionProvider";
import { InstallProvider } from "../pwa/InstallProvider";

function ServiceWorkerRegistration() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => undefined);
  }, []);
  return null;
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <PreferencesProvider>
      <ToastProvider>
        <InstallProvider><SessionProvider>{children}</SessionProvider></InstallProvider>
      </ToastProvider>
      <ServiceWorkerRegistration />
    </PreferencesProvider>
  );
}
