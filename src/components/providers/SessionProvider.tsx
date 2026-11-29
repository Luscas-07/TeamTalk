"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { getApi, type GuestPermissions, type Profile, type TeamTalkApi } from "@/lib/data";
import { config, isSupabaseConfigured } from "@/lib/config";
import { usePrefs } from "./PreferencesProvider";
import { clearHistory } from "@/lib/data/history-cache";

type Status = "loading" | "anonymous" | "no-profile" | "deactivated" | "ready" | "unconfigured" | "error";

interface Session {
  api: TeamTalkApi;
  status: Status;
  profile: Profile | null;
  guestPerms: GuestPermissions | null;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const configured = config.demoMode || isSupabaseConfigured;
  const api = useMemo(() => (configured ? getApi() : null), [configured]);
  const { setLocale } = usePrefs();
  const [status, setStatus] = useState<Status>(configured ? "loading" : "unconfigured");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [guestPerms, setGuestPerms] = useState<GuestPermissions | null>(null);

  const refresh = useCallback(async () => {
    if (!api) return;
    try {
      const uid = await api.currentUserId();
      if (!uid) {
        setProfile(null);
        setStatus("anonymous");
        return;
      }
      const p = await api.getMyProfile();
      if (!p) {
        setProfile(null);
        setStatus("no-profile");
        return;
      }
      setProfile(p);
      if (p.is_active === false) {
        setGuestPerms(null);
        setStatus("deactivated");
        return;
      }
      setGuestPerms(p.role === "guest" ? await api.getMyGuestPermissions() : null);
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }, [api]);

  useEffect(() => {
    // Carregamento inicial da sessão.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [refresh]);

  // Preferência de idioma salva no perfil (RNF-011).
  useEffect(() => {
    if (profile?.locale) setLocale(profile.locale);
  }, [profile?.locale, setLocale]);

  const signOut = useCallback(async () => {
    clearHistory();
    await api?.signOut();
    setProfile(null);
    setGuestPerms(null);
    setStatus("anonymous");
  }, [api]);

  const value = useMemo(
    () => (api ? { api, status, profile, guestPerms, refresh, signOut } : null),
    [api, status, profile, guestPerms, refresh, signOut],
  );

  if (!value) return <UnconfiguredContext>{children}</UnconfiguredContext>;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

const UnconfiguredCtx = createContext(false);
function UnconfiguredContext({ children }: { children: React.ReactNode }) {
  return <UnconfiguredCtx.Provider value={true}>{children}</UnconfiguredCtx.Provider>;
}
export const useIsUnconfigured = () => useContext(UnconfiguredCtx);

export function useSession() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useSession fora do SessionProvider configurado");
  return v;
}

export function useOptionalSession() {
  return useContext(Ctx);
}
