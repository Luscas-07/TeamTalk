"use client";
import Link from "next/link";
import { Fragment, useEffect, useLayoutEffect, useRef } from "react";
import { useParams, usePathname } from "next/navigation";
import { Archive, ArrowLeft, Info, ShieldCheck } from "lucide-react";
import type { ConversationSummary, ConversationType, Message } from "@/lib/data";
import { cachedHistory, needsHistoryBound, prefetchHistory } from "@/lib/data/history-cache";
import { cn, formatDayLabel } from "@/lib/utils";
import { useChat } from "../providers/ChatProvider";
import { usePrefs } from "../providers/PreferencesProvider";
import { useSession } from "../providers/SessionProvider";
import { Avatar, Spinner } from "../ui/Display";
import { conversationTitle } from "../conversations/ConversationList";
import { MessageBubble } from "./MessageBubble";

/** Separadores de dia e agrupamento de mensagens seguidas do mesmo remetente. */
export function groupMessages<T extends Message>(messages: T[]) {
  return messages.map((m, i) => {
    const prev = messages[i - 1];
    const newDay = !prev || new Date(prev.created_at).toDateString() !== new Date(m.created_at).toDateString();
    const firstInRun =
      newDay || !prev || prev.sender_id !== m.sender_id || new Date(m.created_at).getTime() - new Date(prev.created_at).getTime() > 5 * 60_000;
    return { m, newDay, firstInRun };
  });
}

export function DaySeparator({ at }: { at: string }) {
  const { t, locale } = usePrefs();
  return (
    <div className="sticky top-2 z-[1] my-3 flex justify-center">
      <span className="rounded-lg bg-surface px-3 py-1 text-xs font-medium text-muted shadow-soft">
        {formatDayLabel(at, locale, t.common.today, t.common.yesterday)}
      </span>
    </div>
  );
}

const noop = () => undefined;

/**
 * Reabertura: a última página conhecida aparece já no carregamento da rota
 * (somente leitura por alguns instantes, até o chat assumir e revalidar).
 */
function HistoryPreview({ rows, type }: { rows: Message[]; type: ConversationType }) {
  const { profile } = useSession();
  const chat = useChat();
  return (
    <div className="pb-3">
      {groupMessages(rows).map(({ m, newDay, firstInRun }) => (
        <Fragment key={m.id}>
          {newDay && <DaySeparator at={m.created_at} />}
          <MessageBubble
            m={{ ...m, status: "sent" }}
            mine={m.sender_id === profile?.id}
            senderName={chat.people.get(m.sender_id)?.full_name}
            showSender={type !== "direct" && firstInRun}
            firstInRun={firstInRun}
            selected={false}
            onSelect={noop}
            onRetry={noop}
            onDiscard={noop}
            onDelete={noop}
            onOpenAttachment={noop}
          />
        </Fragment>
      ))}
    </div>
  );
}

export const CHAT_BASE: Record<ConversationType, string> = { direct: "/conversas", group: "/grupos", channel: "/canais" };

/** Cabeçalho do chat (igual no carregamento e na conversa aberta). */
export function ChatHeader({
  id,
  kind,
  conv,
  actions,
  onBack,
}: {
  id: string;
  kind: ConversationType;
  conv: ConversationSummary | null;
  actions?: React.ReactNode;
  onBack?: () => void;
}) {
  const { t } = usePrefs();
  const type = conv?.type ?? kind;
  const title = conv ? conversationTitle(conv) : "";
  const subtitle = conv
    ? conv.type === "direct"
      ? conv.other_user_role
        ? t.roles[conv.other_user_role]
        : ""
      : t.common.members(conv.member_count)
    : "";
  return (
    <header className="flex h-14 shrink-0 items-center gap-2 bg-header px-1.5 text-white pt-safe md:h-16 md:border-b md:border-line md:bg-surface md:px-4 md:text-fg">
      <Link href={CHAT_BASE[type]} onClick={onBack} aria-label={t.common.back} className="inline-flex size-11 items-center justify-center rounded-full hover:bg-white/15 md:hidden">
        <ArrowLeft className="size-6" />
      </Link>
      <Link href={`${CHAT_BASE[type]}/${id}/detalhes`} aria-label={`${t.manage.details}: ${title}`} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl py-1 text-left md:-mx-2 md:px-2 md:hover:bg-hover">
        <Avatar name={title || null} seed={conv?.other_user_id ?? id} kind={type} size={40} />
        <span className="min-w-0">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-[16px] font-semibold leading-tight">{title || "…"}</span>
            {conv?.archived_at && <Archive className="size-4 shrink-0 opacity-80" aria-label={t.common.archived} />}
          </span>
          <span className="block truncate text-xs text-white/85 md:text-muted">{subtitle}</span>
        </span>
      </Link>
      <span className="hidden items-center gap-1.5 rounded-full bg-hover px-3 py-1 text-xs text-muted lg:inline-flex" title={t.account.privacyBody}>
        <ShieldCheck className="size-3.5" aria-hidden /> {t.chat.auditedNotice}
      </span>
      {actions ?? (
        <Link href={`${CHAT_BASE[type]}/${id}/detalhes`} aria-label={t.chat.info} title={t.chat.info} className="inline-flex size-11 items-center justify-center rounded-full hover:bg-white/15 md:text-muted md:hover:bg-hover">
          <Info className="size-[22px]" />
        </Link>
      )}
    </header>
  );
}

// Larguras fixas (sem aleatoriedade) para o esqueleto não "pular" entre renders.
const BUBBLES: { mine: boolean; w: string; h?: string }[] = [
  { mine: false, w: "w-[58%]" },
  { mine: false, w: "w-[40%]" },
  { mine: true, w: "w-[52%]" },
  { mine: false, w: "w-[66%]", h: "h-14" },
  { mine: true, w: "w-[36%]" },
  { mine: true, w: "w-[60%]", h: "h-14" },
  { mine: false, w: "w-[46%]" },
];

/** Esqueleto do histórico: ocupa o lugar das mensagens enquanto carregam. */
export function ChatSkeleton() {
  const { t } = usePrefs();
  return (
    <div data-skeleton role="status" aria-busy="true" className="flex min-h-full flex-col justify-end gap-2 px-3 pb-2 pt-6 md:px-[6%]">
      <span className="sr-only">{t.common.loading}</span>
      {BUBBLES.map((b, i) => (
        <div key={i} aria-hidden className={cn("flex", b.mine ? "justify-end" : "justify-start")}>
          <div
            className={cn(
              "rounded-2xl motion-safe:animate-pulse",
              b.h ?? "h-9",
              b.w,
              b.mine ? "rounded-br-md bg-brand-100/80 dark:bg-brand-900/40" : "rounded-bl-md bg-surface/90 shadow-soft",
            )}
          />
        </div>
      ))}
    </div>
  );
}

/**
 * Estado de carregamento da rota /conversas|grupos|canais/[id]. É pré-carregado
 * pelo Next junto da lista, então aparece no mesmo quadro do toque, com o
 * cabeçalho real (vindo da lista em memória) enquanto a página chega do servidor.
 * Já dispara a busca do histórico, reaproveitada pelo chat ao montar.
 */
export function ChatLoading({ kind, id: forced, onBack }: { kind: ConversationType; id?: string; onBack?: () => void }) {
  const { api, profile, guestPerms } = useSession();
  const bounded = needsHistoryBound(profile, guestPerms);
  const chat = useChat();
  const params = useParams<{ id?: string }>();
  const path = usePathname() ?? "";
  const id = forced ?? params?.id ?? path.split("/")[2] ?? "";
  const details = !forced && path.endsWith("/detalhes");

  useEffect(() => {
    if (id && !details) prefetchHistory(api, id, bounded);
  }, [api, id, details, bounded]);

  if (details) {
    return (
      <div className="flex h-full flex-col">
        <div className="flex h-14 shrink-0 items-center bg-header px-1.5 text-white pt-safe md:hidden" />
        <div className="flex flex-1 items-center justify-center"><Spinner /></div>
      </div>
    );
  }
  const conv = chat.conversations.find((c) => c.id === id) ?? null;
  const cached = !details && conv ? cachedHistory(id) : null;
  return (
    <section aria-label={conv ? conversationTitle(conv) : undefined} aria-busy="true" className="flex h-full min-h-0 flex-col">
      <ChatHeader id={id} kind={kind} conv={conv} onBack={onBack} />
      <BottomScroller>
        {cached?.length ? <HistoryPreview rows={cached} type={conv?.type ?? kind} /> : <ChatSkeleton />}
      </BottomScroller>
      <div aria-hidden className="shrink-0 border-t border-line bg-surface/95 px-2 py-2 pb-safe md:px-4 md:py-3">
        <div className="mx-12 h-11 rounded-3xl border border-line bg-surface-2" />
      </div>
    </section>
  );
}

function BottomScroller({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  });
  return (
    <div ref={ref} className="tt-chat-pattern tt-scroll min-h-0 flex-1 overflow-y-auto">
      {children}
    </div>
  );
}
