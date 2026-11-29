"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Archive, ChevronRight, Hash, Megaphone, MessagesSquare, Plus, Users } from "lucide-react";
import type { CollectiveConversation } from "@/lib/data";
import { cn, sectionBase } from "@/lib/utils";
import { Page } from "@/components/shell/Page";
import { Card, EmptyState, ErrorState, ListSkeleton } from "@/components/ui/Display";
import { Button } from "@/components/ui/Button";
import { useSession } from "@/components/providers/SessionProvider";
import { usePrefs } from "@/components/providers/PreferencesProvider";

/**
 * Visão administrativa de todos os grupos e canais (inclusive arquivados).
 * Criação e gestão usam as mesmas telas das seções Grupos e Canais.
 */
export default function ManageConversationsPage() {
  const { api } = useSession();
  const { t } = usePrefs();
  const [items, setItems] = useState<CollectiveConversation[] | null>(null);
  const [error, setError] = useState(false);

  const load = useCallback(() => {
    setError(false);
    api.listCollective().then(setItems).catch(() => setError(true));
  }, [api]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const active = (items ?? []).filter((c) => !c.archived_at);
  const archived = (items ?? []).filter((c) => c.archived_at);

  const row = (c: CollectiveConversation) => (
    <li key={c.id}>
      <Link href={`${sectionBase(c.type)}/${c.id}/detalhes`} className="flex min-h-16 items-center gap-3 px-4 py-3 transition hover:bg-hover">
        <span
          className={cn(
            "inline-flex size-11 shrink-0 items-center justify-center rounded-2xl",
            c.type === "group" ? "bg-brand-100 text-brand-800 dark:bg-brand-900/50 dark:text-brand-200" : "bg-ink text-white dark:bg-gray-700",
          )}
        >
          {c.type === "group" ? <Users className="size-5" aria-hidden /> : <Hash className="size-5" aria-hidden />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate font-semibold">{c.name}</span>
            {c.posting_policy === "admins" && <Megaphone className="size-3.5 shrink-0 text-muted" aria-label={t.list.adminsOnly} />}
          </span>
          <span className="block truncate text-sm text-muted">
            {c.type === "group" ? t.manageConv.group : t.manageConv.channel} · {t.common.members(c.member_ids.length)}
            {c.description ? ` · ${c.description}` : ""}
          </span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />
      </Link>
    </li>
  );

  return (
    <Page title={t.manageConv.title} subtitle={t.manageConv.subtitle} icon={<MessagesSquare className="size-5" />} backHref="/admin" width="lg">
      <div className="mb-4 grid grid-cols-2 gap-2 sm:flex">
        <Link href="/grupos/novo"><Button block icon={<Plus className="size-4" />}>{t.list.createGroup}</Button></Link>
        <Link href="/canais/novo"><Button block variant="secondary" icon={<Plus className="size-4" />}>{t.list.createChannel}</Button></Link>
      </div>

      <Card className="overflow-hidden">
        {!items && !error && <ListSkeleton rows={4} />}
        {error && <ErrorState onRetry={load} />}
        {items && items.length === 0 && <EmptyState icon={<MessagesSquare className="size-7" />} title={t.manageConv.empty} />}
        <ul className="divide-y divide-line">{active.map(row)}</ul>
      </Card>

      {archived.length > 0 && (
        <>
          <h2 className="mb-2 mt-6 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-muted">
            <Archive className="size-4" aria-hidden /> {t.list.archivedSection(archived.length)}
          </h2>
          <Card className="overflow-hidden opacity-90">
            <ul className="divide-y divide-line">{archived.map(row)}</ul>
          </Card>
        </>
      )}
    </Page>
  );
}
