"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Bell, Paperclip } from "lucide-react";
import type { NotificationItem } from "@/lib/data";
import { cn, formatListTime } from "@/lib/utils";
import { Page } from "@/components/shell/Page";
import { Avatar, EmptyState, ErrorState, ListSkeleton, Card } from "@/components/ui/Display";
import { useSession } from "@/components/providers/SessionProvider";
import { usePrefs } from "@/components/providers/PreferencesProvider";
import { conversationHref, useChat } from "@/components/providers/ChatProvider";

export default function NotificationsPage() {
  const { api } = useSession();
  const { t, locale } = usePrefs();
  const { conversations } = useChat();
  const [items, setItems] = useState<NotificationItem[] | null>(null);
  const [error, setError] = useState(false);
  const [onlyUnread, setOnlyUnread] = useState(false);

  const load = useCallback(() => {
    setError(false);
    api.listNotifications(60).then(setItems).catch(() => setError(true));
  }, [api]);

  // Recarrega quando a lista de conversas muda (nova mensagem em tempo real).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load, conversations]);

  const shown = (items ?? []).filter((n) => !onlyUnread || n.is_unread);

  return (
    <Page title={t.notifications.title} subtitle={t.notifications.markAllInfo} icon={<Bell className="size-5" />}>
      <div role="tablist" className="mb-4 inline-flex rounded-full bg-hover p-1">
        {[false, true].map((v) => (
          <button
            key={String(v)}
            role="tab"
            aria-selected={onlyUnread === v}
            onClick={() => setOnlyUnread(v)}
            className={cn("h-9 rounded-full px-4 text-sm font-semibold transition", onlyUnread === v ? "bg-surface text-fg shadow-soft" : "text-muted")}
          >
            {v ? t.notifications.unreadOnly : t.notifications.all}
          </button>
        ))}
      </div>
      <Card className="overflow-hidden">
        {!items && !error && <ListSkeleton rows={5} />}
        {error && <ErrorState onRetry={load} />}
        {items && shown.length === 0 && <EmptyState icon={<Bell className="size-7" />} title={t.notifications.empty} body={t.notifications.emptyBody} />}
        <ul className="divide-y divide-line">
          {shown.map((n) => {
            const where = n.conversation_type === "direct" ? n.sender_name : `${n.conversation_name} · ${n.sender_name}`;
            return (
              <li key={n.message_id}>
                <Link href={conversationHref({ id: n.conversation_id, type: n.conversation_type })} className="flex items-start gap-3 px-4 py-3.5 transition hover:bg-hover">
                  <Avatar name={n.conversation_type === "direct" ? n.sender_name : n.conversation_name} seed={n.conversation_type === "direct" ? n.sender_id : n.conversation_id} kind={n.conversation_type} size={44} />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-baseline justify-between gap-2">
                      <span className={cn("truncate text-[15px]", n.is_unread ? "font-bold" : "font-medium")}>{where}</span>
                      <span className="shrink-0 text-xs text-muted">{formatListTime(n.created_at, locale, t.common.yesterday)}</span>
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 truncate text-sm text-muted">
                      {n.has_attachment && <Paperclip className="size-3.5 shrink-0" aria-hidden />}
                      <span className="truncate">{n.body ?? t.list.attachment}</span>
                    </p>
                  </div>
                  {n.is_unread && <span className="mt-2 size-2.5 shrink-0 rounded-full bg-brand-600" aria-label={t.list.unread(1)} />}
                </Link>
              </li>
            );
          })}
        </ul>
      </Card>
    </Page>
  );
}
