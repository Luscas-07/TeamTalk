"use client";
import Link from "next/link";
import { ArrowLeft, WifiOff, FlaskConical } from "lucide-react";
import { cn } from "@/lib/utils";
import { config } from "@/lib/config";
import { useT } from "../providers/PreferencesProvider";

/** Barra superior laranja das telas mobile. */
export function AppBar({
  title, backHref, actions, children, className, subtitle,
}: { title?: React.ReactNode; subtitle?: React.ReactNode; backHref?: string; actions?: React.ReactNode; children?: React.ReactNode; className?: string }) {
  const t = useT();
  return (
    <header className={cn("bg-header pt-safe text-white md:hidden", className)}>
      <div className="flex h-14 items-center gap-1 px-2">
        {backHref && (
          <Link href={backHref} aria-label={t.common.back} className="inline-flex size-11 items-center justify-center rounded-full hover:bg-white/15">
            <ArrowLeft className="size-6" />
          </Link>
        )}
        <div className={cn("min-w-0 flex-1", !backHref && "pl-2")}>
          {typeof title === "string" ? <h1 className="truncate text-xl font-bold">{title}</h1> : title}
          {subtitle && <p className="truncate text-xs text-white/85">{subtitle}</p>}
        </div>
        {actions && <div className="flex items-center">{actions}</div>}
      </div>
      {children}
    </header>
  );
}

/** Cabeçalho de página no desktop. */
export function PageHeader({ title, subtitle, actions, icon, backHref }: { title: string; subtitle?: string; actions?: React.ReactNode; icon?: React.ReactNode; backHref?: string }) {
  const t = useT();
  return (
    <div className="hidden items-start justify-between gap-4 pb-6 md:flex">
      <div className="flex items-center gap-3">
        {backHref && (
          <Link href={backHref} aria-label={t.common.back} title={t.common.back} className="-ml-2 inline-flex size-11 items-center justify-center rounded-full text-muted hover:bg-hover hover:text-fg">
            <ArrowLeft className="size-5" aria-hidden />
          </Link>
        )}
        {icon && <span className="inline-flex size-11 items-center justify-center rounded-2xl bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-200">{icon}</span>}
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
          {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex shrink-0 gap-2">{actions}</div>}
    </div>
  );
}

export function DemoBanner() {
  const t = useT();
  if (!config.demoMode) return null;
  return (
    <div role="note" className="flex items-center justify-center gap-2 bg-ink px-3 py-1.5 text-center text-xs font-medium text-white pt-safe">
      <FlaskConical className="size-3.5 shrink-0 text-brand-300" aria-hidden />
      <span className="truncate">{t.common.demoBanner}</span>
    </div>
  );
}

export function ConnectionBanner({ offline }: { offline: boolean }) {
  const t = useT();
  if (!offline) return null;
  return (
    <div role="status" className="flex items-center justify-center gap-2 bg-amber-100 px-3 py-1.5 text-xs font-semibold text-amber-900 dark:bg-amber-900/60 dark:text-amber-100">
      <WifiOff className="size-3.5" aria-hidden />
      {t.common.offline}
    </div>
  );
}
