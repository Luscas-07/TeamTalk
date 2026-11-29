"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, CheckCircle2, FileText, ShieldCheck } from "lucide-react";
import { TERMS, TERMS_VERSION } from "@/lib/terms";
import { formatDateTime } from "@/lib/utils";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Form";
import { Notice } from "@/components/ui/Display";
import { usePrefs } from "@/components/providers/PreferencesProvider";
import { useIsUnconfigured, useOptionalSession } from "@/components/providers/SessionProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { Splash, UnconfiguredScreen } from "@/components/shell/AppShell";
import { DemoBanner } from "@/components/shell/Bars";

export function TermsScreen() {
  const unconfigured = useIsUnconfigured();
  if (unconfigured) return <UnconfiguredScreen />;
  return <Terms />;
}

function Terms() {
  const session = useOptionalSession()!;
  const { t, locale } = usePrefs();
  const toast = useToast();
  const router = useRouter();
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState(false);
  const { status, profile } = session;

  useEffect(() => {
    if (status === "anonymous") router.replace("/login");
    else if (status === "ready" && profile?.password_change_required) router.replace("/primeiro-acesso");
  }, [status, profile?.password_change_required, router]);

  if (status !== "ready" || !profile || profile.password_change_required) return <Splash />;

  const accepted = !!profile.terms_accepted_at;
  const mustAccept = profile.role !== "admin" && !accepted;

  const accept = async () => {
    if (!checked) {
      setHint(true);
      return;
    }
    setBusy(true);
    try {
      await session.api.acceptTerms(TERMS_VERSION);
      await session.refresh();
      router.replace("/conversas");
    } catch {
      toast.show({ tone: "error", title: t.common.errorGeneric });
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      <DemoBanner />
      <header className="sticky top-0 z-10 flex h-14 items-center gap-2 border-b border-line bg-surface/95 px-3 backdrop-blur pt-safe md:px-6">
        {!mustAccept && (
          <Link href="/conta" aria-label={t.common.back} className="inline-flex size-10 items-center justify-center rounded-full hover:bg-hover">
            <ArrowLeft className="size-5" />
          </Link>
        )}
        <Logo size={28} />
      </header>
      <main className="mx-auto w-full max-w-2xl flex-1 px-5 py-6 md:py-10">
        <div className="mb-5 flex items-start gap-3">
          <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-200">
            <FileText className="size-6" aria-hidden />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{t.terms.title}</h1>
            <p className="text-sm text-muted">{t.terms.version(TERMS_VERSION)}</p>
          </div>
        </div>
        {mustAccept && <p className="mb-4 text-[15px]">{t.terms.intro}</p>}
        <Notice tone="warn" className="mb-5">{t.terms.draftNotice}</Notice>

        <article className="space-y-4 rounded-2xl border border-line bg-surface p-5 shadow-soft md:p-7">
          {TERMS[locale].map((s) => (
            <section key={s.title}>
              <h2 className="mb-1 flex items-center gap-2 font-semibold">
                {s.title.includes("2.") || s.title.includes("3.") ? <ShieldCheck className="size-4 text-brand-600" aria-hidden /> : null}
                {s.title}
              </h2>
              <p className="text-[15px] leading-relaxed text-muted">{s.body}</p>
            </section>
          ))}
        </article>

        {mustAccept ? (
          <div className="sticky bottom-0 -mx-5 mt-6 border-t border-line bg-bg/95 px-5 py-4 pb-safe backdrop-blur md:static md:mx-0 md:border-0 md:bg-transparent md:px-0">
            <Checkbox checked={checked} onChange={(v) => { setChecked(v); setHint(false); }} label={<strong>{t.terms.accept}</strong>} />
            {hint && <p role="alert" className="mb-2 text-sm font-medium text-danger">{t.terms.mustAccept}</p>}
            <div className="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="ghost" onClick={() => void session.signOut().then(() => router.replace("/login"))}>{t.terms.logoutInstead}</Button>
              <Button onClick={accept} loading={busy} size="lg">{busy ? t.terms.accepting : t.terms.continue}</Button>
            </div>
          </div>
        ) : (
          accepted && (
            <p className="mt-6 flex items-center gap-2 text-sm text-ok-strong dark:text-ok">
              <CheckCircle2 className="size-4" aria-hidden /> {t.terms.acceptedOn(formatDateTime(profile.terms_accepted_at!, locale))}
            </p>
          )
        )}
      </main>
    </div>
  );
}
