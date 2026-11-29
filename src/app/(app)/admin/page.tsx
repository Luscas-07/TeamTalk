"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ChevronRight, FileSearch, KeyRound, MessagesSquare, ShieldCheck, UserPlus, Users, UserCheck, Activity } from "lucide-react";
import type { AdminAction, AdminStats } from "@/lib/data";
import { formatDateTime } from "@/lib/utils";
import { Page } from "@/components/shell/Page";
import { Card, ErrorState, Skeleton } from "@/components/ui/Display";
import { useSession } from "@/components/providers/SessionProvider";
import { usePrefs } from "@/components/providers/PreferencesProvider";

export default function AdminDashboard() {
  const { api } = useSession();
  const { t, locale } = usePrefs();
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [actions, setActions] = useState<AdminAction[] | null>(null);
  const [error, setError] = useState(false);

  const load = useCallback(() => {
    setError(false);
    Promise.all([api.adminStats(), api.adminRecentActions(12)])
      .then(([s, a]) => { setStats(s); setActions(a); })
      .catch(() => setError(true));
  }, [api]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const cards = [
    { label: t.admin.users, value: stats?.users, icon: Users },
    { label: t.admin.guests, value: stats?.guests, icon: UserCheck },
    { label: t.admin.conversations, value: stats?.conversations, icon: MessagesSquare },
    { label: t.admin.messagesToday, value: stats?.messages_today, icon: Activity },
  ];
  const links = [
    { href: "/admin/usuarios/novo", label: t.admin.newUser, desc: t.users.subtitle, icon: UserPlus },
    { href: "/admin/usuarios", label: t.users.title, desc: t.users.changePassword, icon: KeyRound },
    { href: "/admin/permissoes", label: t.admin.managePermissions, desc: t.permissions.subtitle, icon: ShieldCheck },
    { href: "/admin/conversas", label: t.admin.manageConversations, desc: t.manageConv.subtitle, icon: MessagesSquare },
    { href: "/admin/auditoria", label: t.admin.openAudit, desc: t.audit.subtitle, icon: FileSearch },
  ];

  return (
    <Page title={t.admin.title} subtitle={t.admin.subtitle} icon={<ShieldCheck className="size-5" />} width="lg">
      {error ? (
        <ErrorState onRetry={load} />
      ) : (
        <>
          <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {cards.map(({ label, value, icon: Icon }) => (
              <Card key={label} className="p-4">
                <Icon className="mb-3 size-5 text-brand-600" aria-hidden />
                {value === undefined ? <Skeleton className="h-8 w-12" /> : <p className="text-3xl font-extrabold tracking-tight">{value}</p>}
                <p className="mt-0.5 text-sm text-muted">{label}</p>
              </Card>
            ))}
          </div>

          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">{t.admin.quickActions}</h2>
          <Card className="mb-6 divide-y divide-line overflow-hidden">
            {links.map(({ href, label, desc, icon: Icon }) => (
              <Link key={href} href={href} className="flex items-center gap-3 px-4 py-3.5 transition hover:bg-hover">
                <span className="inline-flex size-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-200">
                  <Icon className="size-5" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{label}</span>
                  <span className="block truncate text-sm text-muted">{desc}</span>
                </span>
                <ChevronRight className="size-5 text-muted" aria-hidden />
              </Link>
            ))}
          </Card>

          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">{t.admin.recentActions}</h2>
          <Card className="overflow-hidden">
            {!actions ? (
              <div className="space-y-3 p-4"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-4 w-2/3" /></div>
            ) : actions.length === 0 ? (
              <p className="p-4 text-sm text-muted">{t.admin.noRecentActions}</p>
            ) : (
              <ul className="divide-y divide-line">
                {actions.map((a) => (
                  <li key={a.id} className="flex items-start justify-between gap-3 px-4 py-3 text-sm">
                    <span>
                      <strong>{a.actor_name ?? t.admin.system}</strong> {t.admin.actions[a.action] ?? a.action}{" "}
                      <strong>{a.target_name ?? (a.details?.name as string | undefined) ?? a.target_id ?? ""}</strong>
                    </span>
                    <time className="shrink-0 text-xs text-muted">{formatDateTime(a.occurred_at, locale)}</time>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
    </Page>
  );
}
