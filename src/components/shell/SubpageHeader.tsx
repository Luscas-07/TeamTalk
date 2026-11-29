"use client";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useT } from "../providers/PreferencesProvider";

/**
 * Cabeçalho das telas internas (nova conversa, formulários, detalhes):
 * sempre com botão de voltar. Laranja no celular, neutro no computador.
 */
export function SubpageHeader({
  title, subtitle, backHref, actions, leading,
}: { title: React.ReactNode; subtitle?: React.ReactNode; backHref: string; actions?: React.ReactNode; leading?: React.ReactNode }) {
  const t = useT();
  return (
    <header className="flex min-h-14 shrink-0 items-center gap-1.5 bg-header px-1.5 pt-safe text-white md:min-h-16 md:border-b md:border-line md:bg-surface md:px-3 md:text-fg">
      <Link
        href={backHref}
        aria-label={t.common.back}
        title={t.common.back}
        className="inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-white/15 md:hover:bg-hover"
      >
        <ArrowLeft className="size-6" aria-hidden />
      </Link>
      {leading}
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-[17px] font-bold leading-tight md:text-lg">{title}</h1>
        {subtitle && <p className="truncate text-xs text-white/85 md:text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center">{actions}</div>}
    </header>
  );
}
