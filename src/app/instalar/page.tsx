"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, CheckCircle2, Download, ExternalLink, Share2, ShieldCheck, Smartphone, WifiOff } from "lucide-react";
import { LogoMark } from "@/components/brand/Logo";
import { Button } from "@/components/ui/Button";
import { usePrefs } from "@/components/providers/PreferencesProvider";
import { useOptionalSession } from "@/components/providers/SessionProvider";
import { useInstall } from "@/components/pwa/InstallProvider";

export default function InstallPage() {
  const { locale } = usePrefs();
  const session = useOptionalSession();
  const { canPrompt, isInstalled, platform, requestInstall } = useInstall();
  const [requested, setRequested] = useState(false);
  const [busy, setBusy] = useState(false);
  const en = locale === "en";
  const backHref = session?.status === "ready" ? "/conta" : "/login";

  const install = async () => {
    setBusy(true);
    const accepted = await requestInstall();
    setRequested(accepted);
    setBusy(false);
  };

  const instructions = platform === "ios"
    ? (en
      ? ["Open the TeamTalk link in Safari on your iPhone or iPad.", "Tap Share (square with an upward arrow).", "Choose Add to Home Screen, enable Open as Web App when offered, then tap Add."]
      : ["Abra o link do TeamTalk no Safari do iPhone ou iPad.", "Toque em Compartilhar (quadrado com seta para cima).", "Escolha Adicionar à Tela de Início, mantenha Abrir como App se aparecer e toque em Adicionar."])
    : platform === "android"
      ? (en
        ? ["Open TeamTalk in Chrome on Android.", "Open the three-dot menu and select Install app or Add to Home screen.", "Confirm Install to create the TeamTalk icon."]
        : ["Abra o TeamTalk no Chrome do Android.", "Toque no menu de três pontos e escolha Instalar aplicativo ou Adicionar à tela inicial.", "Confirme para criar o ícone do TeamTalk."])
      : (en
        ? ["Open TeamTalk in Chrome or Microsoft Edge.", "Use the Install app icon in the address bar or the browser menu.", "Confirm installation. TeamTalk will open in its own window."]
        : ["Abra o TeamTalk no Chrome ou Microsoft Edge.", "Clique em Instalar aplicativo na barra de endereço ou no menu do navegador.", "Confirme a instalação. O TeamTalk abrirá em uma janela própria."]);

  return (
    <main className="min-h-dvh bg-bg px-5 py-8 text-fg">
      <div className="mx-auto w-full max-w-lg">
        <Link href={backHref} className="mb-8 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-muted hover:text-fg">
          <ArrowLeft className="size-5" /> {en ? "Back" : "Voltar"}
        </Link>
        <div className="mb-6 flex items-center gap-4">
          <LogoMark size={72} />
          <div>
            <h1 className="text-2xl font-bold">{en ? "Install TeamTalk" : "Instalar TeamTalk"}</h1>
            <p className="mt-1 text-sm text-muted">
              {en ? "TeamTalk on your home screen, without an app store." : "TeamTalk na tela inicial, sem precisar de loja de aplicativos."}
            </p>
          </div>
        </div>

        <section className="rounded-2xl border border-line bg-surface p-5 shadow-soft">
          {isInstalled ? (
            <div role="status" className="flex items-start gap-3 text-sm text-fg">
              <CheckCircle2 className="size-6 shrink-0 text-green-700" />
              <p>{en ? "TeamTalk is already running as an installed app." : "O TeamTalk já está aberto como aplicativo instalado."}</p>
            </div>
          ) : (
            <>
              {canPrompt && (
                <Button block size="lg" loading={busy} icon={<Download className="size-5" />} onClick={() => void install()}>
                  {en ? "Install TeamTalk" : "Instalar TeamTalk"}
                </Button>
              )}
              {requested && (
                <p role="status" className="mt-3 text-sm text-green-700">
                  {en ? "Installation accepted. Look for the TeamTalk icon." : "Instalação aceita. Procure o ícone do TeamTalk no dispositivo."}
                </p>
              )}
              <h2 className="mb-3 mt-4 flex items-center gap-2 text-base font-semibold">
                {platform === "ios" ? <Share2 className="size-5" /> : <Smartphone className="size-5" />}
                {en ? "Install from your browser" : "Instalar pelo navegador"}
              </h2>
              <ol className="list-decimal space-y-3 pl-5 text-sm leading-relaxed text-muted">
                {instructions.map((line) => <li key={line}>{line}</li>)}
              </ol>
            </>
          )}
        </section>

        <div className="mt-5 space-y-3 rounded-2xl border border-line bg-surface p-4">
          <p className="flex items-start gap-3 text-sm text-muted">
            <ShieldCheck className="mt-0.5 size-5 shrink-0 text-brand-700" />
            {en
              ? "Only your TeamTalk username and password are required. Staff never need Vercel, GitHub, or Supabase accounts."
              : "Você acessa apenas com seu usuário e senha do TeamTalk. Colaboradores não precisam de contas Vercel, GitHub ou Supabase."}
          </p>
          <p className="flex items-start gap-3 text-sm text-muted">
            <WifiOff className="mt-0.5 size-5 shrink-0 text-brand-700" />
            {en
              ? "Messages require an internet connection. The offline screen does not save corporate messages on your device."
              : "As mensagens exigem internet. A tela offline não armazena conversas corporativas no dispositivo."}
          </p>
        </div>
        <Link href={backHref} className="mt-6 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-brand-700 hover:underline">
          {en ? "Continue to TeamTalk" : "Continuar para o TeamTalk"} <ExternalLink className="size-4" />
        </Link>
      </div>
    </main>
  );
}
