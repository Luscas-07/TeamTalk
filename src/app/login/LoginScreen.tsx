"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Download, Eye, EyeOff, Lock, Mail, ShieldCheck, Languages } from "lucide-react";
import { ApiError } from "@/lib/data";
import { config } from "@/lib/config";
import { DEMO_ACCOUNTS } from "@/lib/data/demo-api";
import { LogoMark } from "@/components/brand/Logo";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Form";
import { Avatar, Notice, RoleBadge } from "@/components/ui/Display";
import { usePrefs } from "@/components/providers/PreferencesProvider";
import { useIsUnconfigured, useOptionalSession } from "@/components/providers/SessionProvider";
import { UnconfiguredScreen, Splash } from "@/components/shell/AppShell";
import { DemoBanner } from "@/components/shell/Bars";

export function LoginScreen() {
  const unconfigured = useIsUnconfigured();
  if (unconfigured) return <UnconfiguredScreen />;
  return <LoginForm />;
}

function LoginForm() {
  const session = useOptionalSession()!;
  const { t, locale, setLocale } = usePrefs();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (session.status === "ready") router.replace(session.profile?.password_change_required ? "/primeiro-acesso" : "/conversas");
  }, [session.status, session.profile?.password_change_required, router]);

  const submit = async (e?: React.FormEvent, demoEmail?: string) => {
    e?.preventDefault();
    setError(null);
    const em = demoEmail ?? email;
    if (!em || (!demoEmail && !password)) {
      setError(t.login.invalid);
      return;
    }
    setLoading(true);
    try {
      await session.api.signIn(em, password);
      await session.refresh();
    } catch (err) {
      setError(err instanceof ApiError && err.code === "network" ? t.common.offline : t.login.invalid);
      setLoading(false);
    }
  };

  if (session.status === "loading" || session.status === "ready") return <Splash />;

  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      <DemoBanner />
      <div className="flex flex-1 flex-col md:flex-row">
        {/* Painel de marca */}
        <div className="relative flex flex-col justify-end overflow-hidden bg-gradient-to-br from-brand-500 via-brand-600 to-brand-800 px-6 pb-10 pt-14 text-white md:w-[46%] md:justify-center md:px-14">
          <div aria-hidden className="absolute -right-16 -top-16 size-64 rounded-full bg-white/10" />
          <div aria-hidden className="absolute -bottom-24 -left-10 size-72 rounded-full bg-white/5" />
          <div className="relative">
            <div className="mb-6 inline-flex rounded-3xl bg-white/15 p-2 ring-1 ring-white/25 backdrop-blur">
              <LogoMark size={64} />
            </div>
            <h1 className="text-[34px] font-extrabold leading-tight tracking-tight md:text-5xl">
              Team<span className="text-white/80">Talk</span>
            </h1>
            <p className="mt-3 max-w-sm text-lg font-medium text-white/95">{t.login.tagline}</p>
            <p className="mt-2 text-sm text-white/85">{t.login.subtitle}</p>
          </div>
        </div>

        {/* Formulário */}
        <div className="-mt-6 flex flex-1 items-start justify-center rounded-t-3xl bg-bg px-5 pb-10 pt-8 md:mt-0 md:items-center md:rounded-none md:px-10">
          <div className="w-full max-w-sm animate-slide-up">
            <div className="mb-6 flex items-center justify-between">
              <h2 className="text-xl font-bold md:hidden">{t.login.title}</h2>
              <h2 className="hidden text-2xl font-bold md:block">{t.login.title}</h2>
              <button
                onClick={() => setLocale(locale === "pt-BR" ? "en" : "pt-BR")}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-xs font-semibold text-muted hover:text-fg"
                aria-label={locale === "pt-BR" ? "Switch to English" : "Mudar para português"}
              >
                <Languages className="size-4" /> {locale === "pt-BR" ? "EN" : "PT"}
              </button>
            </div>

            {config.demoMode ? (
              <div className="space-y-3">
                <p className="text-sm font-semibold">{t.login.demoAccounts}</p>
                <p className="text-xs text-muted">{t.login.demoHint}</p>
                <ul className="space-y-2">
                  {DEMO_ACCOUNTS.map((a) => (
                    <li key={a.id}>
                      <button
                        disabled={loading}
                        onClick={() => submit(undefined, a.email)}
                        className="flex w-full items-center gap-3 rounded-2xl border border-line bg-surface p-3 text-left shadow-soft transition hover:border-brand-300 hover:bg-brand-50/50 disabled:opacity-60 dark:hover:bg-brand-900/20"
                      >
                        <Avatar name={a.full_name} seed={a.id} size={40} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold">{a.full_name}</span>
                          <span className="block truncate text-xs text-muted">{a.email}</span>
                        </span>
                        <RoleBadge role={a.role} />
                      </button>
                    </li>
                  ))}
                </ul>
                {error && <Notice tone="danger">{error}</Notice>}
              </div>
            ) : (
              <form onSubmit={submit} className="space-y-4" noValidate>
                <Field label={t.login.email}>
                  {(p) => (
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
                      <Input {...p} type="email" autoComplete="username" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} className="pl-10" required />
                    </div>
                  )}
                </Field>
                <Field label={t.login.password}>
                  {(p) => (
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
                      <Input {...p} type={show ? "text" : "password"} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="px-10" required />
                      <button
                        type="button"
                        onClick={() => setShow((v) => !v)}
                        className="absolute right-1 top-1/2 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-lg text-muted hover:text-fg"
                        aria-label={show ? t.login.hidePassword : t.login.showPassword}
                      >
                        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      </button>
                    </div>
                  )}
                </Field>
                {error && <Notice tone="danger">{error}</Notice>}
                <Button type="submit" block size="lg" loading={loading}>
                  {loading ? t.login.submitting : t.login.submit}
                </Button>
                <p className="text-center text-xs text-muted">{t.login.noSelfSignup}</p>
              </form>
            )}

            <Link href="/instalar" className="mt-5 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-brand-700 hover:bg-hover">
              <Download className="size-4" />
              {locale === "en" ? "Install TeamTalk on your device" : "Instalar TeamTalk no dispositivo"}
            </Link>
            <p className="mt-6 flex items-center justify-center gap-1.5 text-center text-xs text-muted">
              <ShieldCheck className="size-3.5" aria-hidden /> {t.login.auditNotice}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
