"use client";
import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { useSession, useIsUnconfigured } from "../providers/SessionProvider";
import { ChatProvider, useChat } from "../providers/ChatProvider";
import { OpeningProvider, useOpening } from "./Opening";
import { useT } from "../providers/PreferencesProvider";
import { Logo } from "../brand/Logo";
import { Button } from "../ui/Button";
import { ErrorState, Spinner } from "../ui/Display";
import { BottomNav, NavRail } from "./Navigation";
import { ConnectionBanner, DemoBanner } from "./Bars";

export function Splash() {
  const t = useT();
  return (
    <div className="flex h-dvh flex-col items-center justify-center gap-6 bg-bg">
      <Logo size={44} />
      <Spinner label={t.common.loading} />
    </div>
  );
}

export function UnconfiguredScreen() {
  const t = useT();
  return (
    <div className="flex min-h-dvh items-center justify-center bg-bg p-6">
      <div className="max-w-md space-y-4 rounded-3xl border border-line bg-surface p-8 text-center shadow-soft">
        <Logo size={40} className="justify-center" />
        <h1 className="text-lg font-bold">{t.login.notConfigured}</h1>
        <p className="text-sm text-muted">{t.login.notConfiguredBody}</p>
      </div>
    </div>
  );
}

/** Rotas privadas: exige sessão, perfil e aceite dos termos (RF-005). */
export function AppShell({ children }: { children: React.ReactNode }) {
  const unconfigured = useIsUnconfigured();
  if (unconfigured) return <UnconfiguredScreen />;
  return <Gate>{children}</Gate>;
}

function Gate({ children }: { children: React.ReactNode }) {
  const { status, profile, refresh, signOut } = useSession();
  const t = useT();
  const router = useRouter();
  const pathname = usePathname();
  const needsPassword = status === "ready" && !!profile?.password_change_required;
  const needsTerms = status === "ready" && profile?.role !== "admin" && !profile?.terms_accepted_at;

  useEffect(() => {
    if (status === "anonymous") router.replace("/login");
    else if (needsPassword && pathname !== "/primeiro-acesso") router.replace("/primeiro-acesso");
    else if (!needsPassword && pathname === "/primeiro-acesso" && status === "ready")
      router.replace(needsTerms ? "/termos" : "/conversas");
    else if (!needsPassword && needsTerms && pathname !== "/termos") router.replace("/termos");
  }, [status, needsPassword, needsTerms, pathname, router]);

  if (status === "error") return <div className="flex h-dvh items-center justify-center"><ErrorState onRetry={() => void refresh()} /></div>;
  if (status === "deactivated") {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
        <Logo size={44} />
        <h1 className="text-xl font-bold">Conta desativada</h1>
        <p className="max-w-sm text-sm text-muted">
          Seu acesso ao TeamTalk foi suspenso pelo Administrador. As mensagens e o histórico permanecem preservados.
          Procure o Administrador se precisar reativar sua conta.
        </p>
        <Button variant="outline" icon={<LogOut className="size-4" />}
          onClick={() => void signOut().then(() => router.replace("/login"))}>Sair</Button>
      </div>
    );
  }
  if (status === "no-profile") {
    return (
      <div className="flex h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
        <Logo size={40} />
        <p className="max-w-sm text-sm text-muted">{t.login.noProfile}</p>
        <Button variant="outline" icon={<LogOut className="size-4" />} onClick={() => void signOut().then(() => router.replace("/login"))}>
          {t.account.logout}
        </Button>
      </div>
    );
  }
  if (status !== "ready" || (needsPassword && pathname !== "/primeiro-acesso") ||
      (!needsPassword && (needsTerms || pathname === "/primeiro-acesso"))) return <Splash />;
  if (needsPassword) return <>{children}</>;
  return (
    <ChatProvider>
      <OpeningProvider>
        <Frame>{children}</Frame>
      </OpeningProvider>
    </ChatProvider>
  );
}

const IMMERSIVE = /^\/(conversas|grupos|canais)\/.+/;

function Frame({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { realtime } = useChat();
  const { pending } = useOpening();
  const immersive = IMMERSIVE.test(path) || !!pending;
  const t = useT();
  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-bg">
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[70] focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2 focus:shadow-pop">
        {t.nav.skipToContent}
      </a>
      <DemoBanner />
      <ConnectionBanner offline={realtime === "offline"} />
      <div className="flex min-h-0 flex-1">
        <NavRail />
        <main id="conteudo" className="flex min-h-0 min-w-0 flex-1 flex-col">
          {children}
        </main>
      </div>
      {!immersive && <BottomNav />}
    </div>
  );
}
