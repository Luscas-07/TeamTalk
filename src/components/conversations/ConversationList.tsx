"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { Archive, Ban, Bell, ChevronDown, Hash, Megaphone, MessageSquarePlus, Paperclip, Plus, Search, UserPlus, Users, X } from "lucide-react";
import type { ConversationSummary, ConversationType } from "@/lib/data";
import { needsHistoryBound, prefetchHistory } from "@/lib/data/history-cache";
import { isPlainClick, useOpening } from "../shell/Opening";
import { cn, formatListTime, sectionBase } from "@/lib/utils";
import { conversationHref, useChat } from "../providers/ChatProvider";
import { usePrefs } from "../providers/PreferencesProvider";
import { useSession } from "../providers/SessionProvider";
import { Avatar, EmptyState, ErrorState, ListSkeleton, UnreadBadge, RoleBadge } from "../ui/Display";
import { Logo } from "../brand/Logo";
import { AppBar } from "../shell/Bars";
import { Button } from "../ui/Button";

export function conversationTitle(c: ConversationSummary) {
  return c.type === "direct" ? c.other_user_name ?? "—" : c.name ?? "—";
}

function Preview({ c }: { c: ConversationSummary }) {
  const { t } = usePrefs();
  const { profile } = useSession();
  const { people } = useChat();
  if (!c.last_message_at) return <span className="italic">{c.description || t.list.noMessages}</span>;
  const who =
    c.last_message_sender_id === profile?.id
      ? `${t.common.you}: `
      : c.type !== "direct" && c.last_message_sender_id
        ? `${people.get(c.last_message_sender_id)?.full_name.split(" ")[0] ?? ""}: `
        : "";
  if (c.last_message_deleted) {
    return (
      <span className="inline-flex items-center gap-1 italic">
        <Ban className="size-3.5" aria-hidden />
        {t.list.deletedMessage}
      </span>
    );
  }
  return (
    <span className="inline-flex min-w-0 items-center gap-1">
      <span className="truncate">
        {who}
        {c.last_message_has_attachment && !c.last_message_body ? "" : c.last_message_body}
      </span>
      {c.last_message_has_attachment && (
        <span className="inline-flex shrink-0 items-center gap-0.5">
          <Paperclip className="size-3.5" aria-hidden />
          {!c.last_message_body && t.list.attachment}
        </span>
      )}
    </span>
  );
}

export function ConversationItem({ c, active }: { c: ConversationSummary; active: boolean }) {
  const { t, locale } = usePrefs();
  const { api, profile, guestPerms } = useSession();
  const opening = useOpening();
  const title = conversationTitle(c);
  return (
    <li>
      <Link
        href={conversationHref(c)}
        aria-current={active ? "page" : undefined}
        // O histórico começa a carregar já no toque, antes da navegação.
        onPointerDown={() => prefetchHistory(api, c.id, needsHistoryBound(profile, guestPerms))}
        onClick={(e) => {
          if (!active && isPlainClick(e)) opening.open(c.id);
        }}
        className={cn(
          "flex items-center gap-3 px-4 py-3 transition-colors",
          active ? "bg-brand-50 dark:bg-brand-900/25" : "hover:bg-hover",
        )}
      >
        <Avatar name={title} seed={c.other_user_id ?? c.id} kind={c.type} size={50} />
        <div className="min-w-0 flex-1 border-b border-line/0 py-0.5">
          <div className="flex items-baseline justify-between gap-2">
            <span className="flex min-w-0 items-center gap-1.5">
              <span className={cn("truncate text-[15px]", c.unread_count ? "font-bold" : "font-semibold")}>{title}</span>
              {c.type === "direct" && c.other_user_role === "guest" && <RoleBadge role="guest" className="shrink-0 !px-1.5 !text-[10px]" />}
              {c.archived_at && (
                <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-hover px-1.5 py-0.5 text-[10px] font-semibold uppercase text-muted">
                  <Archive className="size-3" aria-hidden /> {t.common.archived}
                </span>
              )}
              {!c.archived_at && c.posting_policy === "admins" && (
                <Megaphone className="size-3.5 shrink-0 text-muted" aria-label={t.list.adminsOnly} />
              )}
            </span>
            <span className={cn("shrink-0 text-xs", c.unread_count ? "font-semibold text-brand-700 dark:text-brand-300" : "text-muted")}>
              {formatListTime(c.last_message_at ?? c.created_at, locale, t.common.yesterday)}
            </span>
          </div>
          <div className="mt-0.5 flex items-center justify-between gap-2">
            <span className={cn("min-w-0 truncate text-sm", c.unread_count ? "font-medium text-fg" : "text-muted")}>
              <Preview c={c} />
            </span>
            <UnreadBadge count={c.unread_count} />
            {c.unread_count > 0 && <span className="sr-only">{t.list.unread(c.unread_count)}</span>}
          </div>
        </div>
      </Link>
    </li>
  );
}

const META: Record<ConversationType, { icon: typeof Users }> = {
  direct: { icon: MessageSquarePlus },
  group: { icon: Users },
  channel: { icon: Hash },
};

/** Ação principal contextual de cada seção, conforme o perfil. */
function usePrimaryAction(kind: ConversationType) {
  const { t } = usePrefs();
  const { profile, guestPerms } = useSession();
  const isAdmin = profile?.role === "admin";
  if (kind === "direct") {
    const canStart = profile?.role !== "guest" || !!guestPerms?.can_start_direct;
    return canStart ? { href: "/conversas/nova", label: t.list.newConversation, icon: MessageSquarePlus } : null;
  }
  if (!isAdmin) return null;
  return kind === "group"
    ? { href: "/grupos/novo", label: t.list.createGroup, icon: Plus }
    : { href: "/canais/novo", label: t.list.createChannel, icon: Plus };
}

export function ConversationListPane({ kind }: { kind: ConversationType }) {
  const { t } = usePrefs();
  const { conversations, listStatus, reload, people } = useChat();
  const { profile } = useSession();
  const path = usePathname();
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const primary = usePrimaryAction(kind);
  const isAdmin = profile?.role === "admin";
  const othersCount = [...people.keys()].filter((id) => id !== profile?.id).length;

  const { active, archived } = useMemo(() => {
    const q = query.trim().toLowerCase();
    const all = conversations
      .filter((c) => c.type === kind)
      .filter((c) => !q || conversationTitle(c).toLowerCase().includes(q) || (c.last_message_body ?? "").toLowerCase().includes(q));
    return { active: all.filter((c) => !c.archived_at), archived: all.filter((c) => c.archived_at) };
  }, [conversations, kind, query]);

  const title = kind === "direct" ? t.nav.conversations : kind === "group" ? t.nav.groups : t.nav.channels;
  const Icon = META[kind].icon;

  // Estado vazio específico por seção e perfil.
  const empty = (() => {
    if (kind === "direct") {
      if (isAdmin && othersCount === 0) {
        return {
          icon: <UserPlus className="size-7" />,
          title: t.list.emptyDirectAdminTitle,
          body: t.list.emptyDirectAdminBody,
          action: { href: "/admin/usuarios/novo?voltar=%2Fconversas%2Fnova&iniciar=1", label: t.list.registerCollaborator, icon: UserPlus },
        };
      }
      return { icon: <Icon className="size-7" />, title: t.list.emptyDirectTitle, body: t.list.emptyDirectBody, action: primary };
    }
    if (kind === "group") {
      return { icon: <Icon className="size-7" />, title: t.list.emptyGroupsTitle, body: isAdmin ? t.list.emptyGroupsAdminBody : t.list.emptyGroupsBody, action: primary };
    }
    return { icon: <Icon className="size-7" />, title: t.list.emptyChannelsTitle, body: isAdmin ? t.list.emptyChannelsAdminBody : t.list.emptyChannelsBody, action: primary };
  })();

  const searchBox = (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t.list.searchPlaceholder}
        aria-label={t.list.searchPlaceholder}
        className="h-10 w-full rounded-full border border-transparent bg-hover pl-9 pr-9 text-sm text-fg placeholder:text-muted focus:border-brand-600 focus:bg-surface focus:outline-none"
      />
      {query && (
        <button onClick={() => setQuery("")} className="absolute right-1 top-1/2 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-muted hover:bg-line" aria-label={t.newChat.clearSearch}>
          <X className="size-4" />
        </button>
      )}
    </div>
  );

  const nothing = active.length === 0 && archived.length === 0;

  return (
    <section aria-label={title} className="flex h-full min-h-0 flex-col bg-surface">
      <AppBar
        title={kind === "direct" ? <Logo size={30} tone="inverse" /> : title}
        actions={
          <>
            <Link href="/notificacoes" aria-label={t.nav.notifications} className="inline-flex size-11 items-center justify-center rounded-full hover:bg-white/15">
              <Bell className="size-[22px]" />
            </Link>
            <button
              onClick={() => setSearchOpen((v) => !v)}
              aria-label={t.common.search}
              aria-expanded={searchOpen}
              className="inline-flex size-11 items-center justify-center rounded-full hover:bg-white/15"
            >
              <Search className="size-[22px]" />
            </button>
          </>
        }
      >
        {searchOpen && <div className="px-3 pb-3 [&_input]:bg-white [&_input]:text-ink dark:[&_input]:bg-surface dark:[&_input]:text-fg">{searchBox}</div>}
      </AppBar>

      <div className="hidden border-b border-line px-4 pb-3 pt-5 md:block">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h1 className="text-xl font-bold tracking-tight">{title}</h1>
          {primary && (
            <Link
              href={primary.href}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-brand-700 px-3.5 text-sm font-semibold text-white shadow-soft transition hover:bg-brand-800"
            >
              <primary.icon className="size-4" aria-hidden />
              {primary.label}
            </Link>
          )}
        </div>
        {searchBox}
      </div>

      <div className="tt-scroll relative min-h-0 flex-1 overflow-y-auto">
        {listStatus === "loading" && <ListSkeleton />}
        {listStatus === "error" && <ErrorState onRetry={() => void reload()} />}
        {listStatus === "ready" && nothing && (
          query ? (
            <EmptyState
              icon={<Search className="size-7" />}
              title={t.newChat.noResults(query)}
              action={<Button variant="outline" size="sm" onClick={() => setQuery("")}>{t.newChat.clearSearch}</Button>}
            />
          ) : (
            <EmptyState
              icon={empty.icon}
              title={empty.title}
              body={empty.body}
              action={
                empty.action ? (
                  <Link href={empty.action.href}>
                    <Button icon={<empty.action.icon className="size-4" />}>{empty.action.label}</Button>
                  </Link>
                ) : undefined
              }
            />
          )
        )}
        {listStatus === "ready" && !nothing && (
          <div className="pb-24 md:pb-4">
            <ul>
              {active.map((c) => (
                <ConversationItem key={c.id} c={c} active={path.startsWith(`${sectionBase(c.type)}/${c.id}`)} />
              ))}
            </ul>
            {archived.length > 0 && (
              <div className="mt-2 border-t border-line">
                <button
                  type="button"
                  aria-expanded={showArchived}
                  onClick={() => setShowArchived((v) => !v)}
                  className="flex min-h-12 w-full items-center gap-2 px-4 text-sm font-semibold text-muted hover:bg-hover"
                >
                  <Archive className="size-4" aria-hidden />
                  <span className="flex-1 text-left">{t.list.archivedSection(archived.length)}</span>
                  <ChevronDown className={cn("size-4 transition-transform", showArchived && "rotate-180")} aria-hidden />
                </button>
                {showArchived && (
                  <ul className="opacity-90">
                    {archived.map((c) => (
                      <ConversationItem key={c.id} c={c} active={path.startsWith(`${sectionBase(c.type)}/${c.id}`)} />
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {primary && !(listStatus === "ready" && nothing) && (
        <Link
          href={primary.href}
          aria-label={primary.label}
          className="absolute bottom-5 right-4 z-10 inline-flex size-14 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-pop transition hover:bg-brand-700 active:scale-95 md:hidden"
        >
          <primary.icon className="size-6" aria-hidden />
        </Link>
      )}
    </section>
  );
}
