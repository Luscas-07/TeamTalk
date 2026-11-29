"use client";
import Link from "next/link";
import { useEffect } from "react";
import { useParams, usePathname } from "next/navigation";
import { Archive, ArrowLeft, Info, ShieldCheck } from "lucide-react";
import type { ConversationSummary, ConversationType } from "@/lib/data";
import { needsHistoryBound, prefetchHistory } from "@/lib/data/history-cache";
import { cn } from "@/lib/utils";
import { useChat } from "../providers/ChatProvider";
import { usePrefs } from "../providers/PreferencesProvider";
import { useSession } from "../providers/SessionProvider";
import { Avatar, Spinner } from "../ui/Display";
import { conversationTitle } from "../conversations/ConversationList";

export const CHAT_BASE: Record<ConversationType, string> = { direct: "/conversas", group: "/grupos", channel: "/canais" };

/** Cabeçalho do chat (igual no carregamento e na conversa aberta). */
export function ChatHeader({
  id,
  kind,
  conv,
  actions,
}: {
  id: string;
  kind: ConversationType;
  conv: ConversationSummary | null;
  actions?: React.ReactNode;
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
      <Link href={CHAT_BASE[type]} aria-label={t.common.back} className="inline-flex size-11 items-center justify-center rounded-full hover:bg-white/15 md:hidden">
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
export function ChatLoading({ kind }: { kind: ConversationType }) {
  const { api, profile, guestPerms } = useSession();
  const bounded = needsHistoryBound(profile, guestPerms);
  const chat = useChat();
  const params = useParams<{ id?: string }>();
  const path = usePathname() ?? "";
  const id = params?.id ?? path.split("/")[2] ?? "";
  const details = path.endsWith("/detalhes");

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
  return (
    <section aria-label={conv ? conversationTitle(conv) : undefined} aria-busy="true" className="flex h-full min-h-0 flex-col">
      <ChatHeader id={id} kind={kind} conv={conv} />
      <div className="tt-chat-pattern tt-scroll min-h-0 flex-1 overflow-y-auto">
        <ChatSkeleton />
      </div>
      <div aria-hidden className="shrink-0 border-t border-line bg-surface/95 px-2 py-2 pb-safe md:px-4 md:py-3">
        <div className="mx-12 h-11 rounded-3xl border border-line bg-surface-2" />
      </div>
    </section>
  );
}
