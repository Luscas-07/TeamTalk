"use client";
import Link from "next/link";
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Archive, ArchiveRestore, ArrowLeft, Eye, FileSearch, FileText, Info, Lock, Megaphone, MessageCircleOff, Pencil, ShieldCheck, UserPlus } from "lucide-react";
import { cachedHistory, FIRST_PAGE, getHistoryGeneration, historyBound, loadHistory, needsHistoryBound, rememberHistory } from "@/lib/data/history-cache";
import { ApiError, type AuditRecord, type ConversationType, type Message } from "@/lib/data";
import { formatBytes, formatDateTime, newId, openAsyncUrl } from "@/lib/utils";
import { useChat } from "../providers/ChatProvider";
import { usePrefs } from "../providers/PreferencesProvider";
import { useSession } from "../providers/SessionProvider";
import { useToast } from "../providers/ToastProvider";
import { EmptyState, ErrorState, Spinner } from "../ui/Display";
import { ActionMenu } from "../ui/ActionMenu";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { Button } from "../ui/Button";
import { Modal } from "../ui/Modal";
import { conversationTitle } from "../conversations/ConversationList";
import { MessageBubble, type UiMessage } from "./MessageBubble";
import { Composer } from "./Composer";
import { CHAT_BASE as BASE, ChatHeader, ChatSkeleton, DaySeparator, groupMessages } from "./ChatShell";

// Primeira página menor (abre mais rápido); as anteriores vêm em blocos maiores.
const PAGE = 50;

export function ChatView({ id, kind }: { id: string; kind: ConversationType }) {
  const { api, profile, guestPerms } = useSession();
  const { t, locale } = usePrefs();
  const toast = useToast();
  const chat = useChat();
  const conv = chat.conversations.find((c) => c.id === id) ?? null;

  // Reabertura: mostra na hora a última página conhecida e revalida em seguida.
  const [initial] = useState(() => chat.conversations.some((c) => c.id === id) ? cachedHistory(id) : null);
  const [messages, setMessages] = useState<UiMessage[]>(() => initial?.map((m) => ({ ...m, status: "sent" as const })) ?? []);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(initial ? "ready" : "loading");
  const [hasMore, setHasMore] = useState(() => (initial ? initial.length >= FIRST_PAGE : false));
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [deletedMenu, setDeletedMenu] = useState<Message | null>(null);
  const [auditTarget, setAuditTarget] = useState<Message | null>(null);
  const [auditRecord, setAuditRecord] = useState<AuditRecord | null>(null);
  const [auditStatus, setAuditStatus] = useState<"loading" | "ready" | "error">("loading");

  const scroller = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const preserveFrom = useRef<number | null>(null);
  const cachedGeneration = useRef(getHistoryGeneration());
  const receivedSequence = useRef(0);
  const recentConfirmed = useRef(new Map<string, { sequence: number; message: Message }>());
  const [retriedList, setRetriedList] = useState(false);

  const isGuest = profile?.role === "guest";
  const bounded = needsHistoryBound(profile, guestPerms);
  const canAttach = !isGuest || !!guestPerms?.can_send_attachments;
  const isAdmin = profile?.role === "admin";
  const archived = !!conv?.archived_at;
  // Canal com publicação restrita: somente Administradores escrevem.
  const readOnly = conv?.posting_policy === "admins" && !isAdmin;

  const markRead = useCallback(() => {
    if (document.visibilityState !== "visible") return;
    chat.markLocalRead(id);
    api.markRead(id).catch(() => undefined);
  }, [api, chat, id]);

  const load = async (retry = false) => {
    const showing = !retry && !!conv && cachedHistory(id) !== null;
    const snapshotGeneration = getHistoryGeneration();
    const snapshotSequence = receivedSequence.current;
    if (!showing) setStatus("loading");
    try {
      const rows = await loadHistory(api, id, { fresh: true, bounded });
      if (getHistoryGeneration() !== snapshotGeneration) return;
      cachedGeneration.current = snapshotGeneration;
      // Mescla o resultado da consulta com eventos Realtime e envios concluídos
      // depois que a consulta começou; sem perder mensagens nem reverter exclusões.
      setMessages((prev) => {
        if (getHistoryGeneration() !== snapshotGeneration) return prev;
        const oldest = rows[0]?.created_at;
        const merged = new Map<string, UiMessage>();
        for (const p of prev) {
          if (p.status !== "sent" || (!!oldest && p.created_at < oldest)) merged.set(p.id, p);
        }
        for (const m of rows) merged.set(m.id, { ...m, status: "sent" });
        for (const event of recentConfirmed.current.values()) {
          if (event.sequence > snapshotSequence) {
            merged.set(event.message.id, { ...event.message, status: "sent" });
          }
        }
        return [...merged.values()].sort((a, b) => a.created_at.localeCompare(b.created_at));
      });
      if (!showing) {
        setHasMore(rows.length >= FIRST_PAGE);
        stickToBottom.current = true;
      }
      setStatus("ready");
      markRead();
    } catch {
      if (!showing) setStatus("error");
      else toast.show({ tone: "error", title: t.common.errorGeneric });
    }
  };

  // Ao sair, guarda a página visível para a próxima abertura ser instantânea.
  const latest = useRef(messages);
  useEffect(() => {
    latest.current = messages;
  }, [messages]);
  useEffect(() => {
    return () => {
      const sent = latest.current.filter((m) => m.status === "sent");
      if (sent.length) rememberHistory(id, sent, cachedGeneration.current);
    };
  }, [id]);

  useEffect(() => {
    // Carrega o histórico ao abrir a conversa (RF-009).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    chat.setActive(id);
    return () => chat.setActive(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Conversa recém-criada que ainda não está na lista local.
  useEffect(() => {
    if (!conv && chat.listStatus === "ready" && !retriedList) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setRetriedList(true);
      void chat.reload();
    }
  }, [conv, chat, retriedList]);

  // Tempo real: novas mensagens, exclusões e ressincronização após queda.
  useEffect(() => {
    return chat.addListener((m, kind) => {
      if (kind === "resync") {
        historyBound(api, id, bounded).then((after) => api.listMessages(id, { limit: PAGE, after })).then((rows) => {
          setMessages((prev) => {
            const pending = prev.filter((p) => p.status !== "sent");
            const map = new Map(prev.filter((p) => p.status === "sent").map((p) => [p.id, p]));
            rows.forEach((r) => map.set(r.id, { ...r, status: "sent" }));
            const merged = [...map.values(), ...pending.filter((p) => !map.has(p.id))];
            return merged.sort((a, b) => a.created_at.localeCompare(b.created_at));
          });
        }).catch(() => undefined);
        return;
      }
      if (m.conversation_id !== id) return;
      recentConfirmed.current.set(m.id, { sequence: ++receivedSequence.current, message: m });
      setMessages((prev) => {
        const i = prev.findIndex((p) => p.id === m.id);
        if (i >= 0) {
          const next = [...prev];
          next[i] = { ...m, status: "sent" };
          return next;
        }
        if (kind === "update") return prev;
        return [...prev, { ...m, status: "sent" as const }].sort((a, b) => a.created_at.localeCompare(b.created_at));
      });
      if (kind === "insert" && m.sender_id !== profile?.id) markRead();
    });
  }, [api, bounded, chat, id, markRead, profile?.id]);

  useEffect(() => {
    const onVis = () => document.visibilityState === "visible" && markRead();
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [markRead]);

  // Rolagem: mantém no fim ao receber/enviar; preserva posição ao carregar anteriores.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    if (preserveFrom.current !== null) {
      el.scrollTop = el.scrollHeight - preserveFrom.current;
      preserveFrom.current = null;
    } else if (stickToBottom.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, status]);

  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
  };

  const loadOlder = async () => {
    const first = messages.find((m) => m.status === "sent");
    if (!first || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const after = await historyBound(api, id, bounded);
      const rows = await api.listMessages(id, { before: first.created_at, after, limit: PAGE });
      preserveFrom.current = scroller.current ? scroller.current.scrollHeight - scroller.current.scrollTop : null;
      setMessages((prev) => [...rows.map((m) => ({ ...m, status: "sent" as const })), ...prev]);
      setHasMore(rows.length === PAGE);
    } catch {
      toast.show({ tone: "error", title: t.common.errorGeneric });
    } finally {
      setLoadingOlder(false);
    }
  };

  // Histórico progressivo: carrega a página anterior ao chegar perto do topo
  // (o botão continua disponível para teclado e leitores de tela).
  const olderSentinel = useRef<HTMLDivElement>(null);
  const olderBusy = useRef(false);
  const loadOlderRef = useRef(loadOlder);
  useEffect(() => {
    loadOlderRef.current = loadOlder;
  });
  useEffect(() => {
    const el = olderSentinel.current;
    const root = scroller.current;
    if (!el || !root || !hasMore || status !== "ready" || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting || olderBusy.current) return;
        olderBusy.current = true;
        void loadOlderRef.current().finally(() => {
          olderBusy.current = false;
        });
      },
      { root, rootMargin: "240px 0px 0px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, status, messages.length]);

  const deliver = async (draft: UiMessage) => {
    try {
      const saved = await api.sendMessage({ id: draft.id, conversationId: id, body: draft.body, file: draft.file });
      recentConfirmed.current.set(saved.id, { sequence: ++receivedSequence.current, message: saved });
      setMessages((prev) => prev.map((p) => (p.id === draft.id ? { ...saved, status: "sent" } : p)));
      chat.upsertLocalMessage(saved);
    } catch (e) {
      setMessages((prev) => prev.map((p) => (p.id === draft.id ? { ...p, status: "failed" } : p)));
      if (e instanceof ApiError && e.code === "forbidden") toast.show({ tone: "error", title: t.common.forbidden });
    }
  };

  const send = (body: string, file: File | null) => {
    if (!profile) return;
    const draft: UiMessage = {
      id: newId(),
      conversation_id: id,
      sender_id: profile.id,
      body: body || null,
      attachment_path: null,
      attachment_name: file?.name ?? null,
      attachment_size: file?.size ?? null,
      attachment_mime: file?.type ?? null,
      created_at: new Date().toISOString(),
      deleted_at: null,
      status: "sending",
      file,
    };
    stickToBottom.current = true;
    setMessages((prev) => [...prev, draft]);
    void deliver(draft);
  };

  const retry = (mid: string) => {
    const m = messages.find((x) => x.id === mid);
    if (!m) return;
    setMessages((prev) => prev.map((p) => (p.id === mid ? { ...p, status: "sending" } : p)));
    void deliver({ ...m, status: "sending" });
  };

  const doDelete = async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    try {
      await api.deleteMessage(confirmDelete);
      const now = new Date().toISOString();
      setMessages((prev) =>
        prev.map((p) =>
          p.id === confirmDelete
            ? { ...p, deleted_at: now, body: null, attachment_path: null, attachment_name: null, attachment_size: null, attachment_mime: null }
            : p,
        ),
      );
      const target = messages.find((m) => m.id === confirmDelete);
      if (target) chat.upsertLocalMessage({ ...target, deleted_at: now, body: null, attachment_path: null });
      setConfirmDelete(null);
      setSelected(null);
    } catch {
      toast.show({ tone: "error", title: t.common.errorGeneric });
    } finally {
      setDeleting(false);
    }
  };

  const openAttachment = (path: string) =>
    openAsyncUrl(() => api.getAttachmentUrl(path)).catch(() => toast.show({ tone: "error", title: t.chat.downloadFailed }));

  const inspectDeleted = async (m: Message) => {
    if (profile?.role !== "admin" || !m.deleted_at) return;
    setDeletedMenu(null);
    setAuditTarget(m);
    setAuditRecord(null);
    setAuditStatus("loading");
    try {
      const record = await api.auditDeletedMessage(m.id);
      setAuditRecord(record);
      setAuditStatus("ready");
    } catch {
      setAuditStatus("error");
    }
  };

  const toggleArchive = async (value: boolean) => {
    setArchiving(true);
    try {
      await api.setArchived(id, value);
      setConfirmArchive(false);
      await chat.reload();
      toast.show({ tone: "success", title: value ? t.manage.archivedToast : t.manage.unarchivedToast });
    } catch {
      toast.show({ tone: "error", title: t.common.errorGeneric });
    } finally {
      setArchiving(false);
    }
  };

  const grouped = useMemo(() => groupMessages(messages), [messages]);

  const title = conv ? conversationTitle(conv) : "";
  const type = conv?.type ?? kind;
  const showHistoryNotice = isGuest && !guestPerms?.can_view_prior_history && type !== "direct";

  if (!conv && chat.listStatus === "ready" && retriedList && status !== "loading") {
    return (
      <div className="flex h-full flex-col">
        <MobileBack href={BASE[kind]} />
        <EmptyState icon={<MessageCircleOff className="size-7" />} title={t.chat.notFound} action={<Link href={BASE[kind]}><Button variant="outline" size="sm">{t.common.back}</Button></Link>} />
      </div>
    );
  }

  return (
    <section aria-label={title} className="flex h-full min-h-0 flex-col">
      {/* Cabeçalho da conversa */}
      <ChatHeader
        id={id}
        kind={kind}
        conv={conv}
        actions={
          isAdmin && type !== "direct" ? (
            <ActionMenu
              tone="inverse"
              label={t.common.moreOptions}
              items={[
                { label: t.manage.details, icon: <Info />, href: `${BASE[type]}/${id}/detalhes` },
                { label: t.manage.edit, icon: <Pencil />, href: `${BASE[type]}/${id}/detalhes`, hidden: archived },
                { label: t.manage.manageMembers, icon: <UserPlus />, href: `${BASE[type]}/${id}/detalhes`, hidden: archived },
                { label: t.manage.viewInAudit, icon: <FileSearch />, href: `/admin/auditoria?conversa=${encodeURIComponent(id)}` },
                archived
                  ? { label: t.manage.unarchive, icon: <ArchiveRestore />, onSelect: () => void toggleArchive(false) }
                  : { label: type === "group" ? t.manage.archiveGroup : t.manage.archiveChannel, icon: <Archive />, tone: "danger", onSelect: () => setConfirmArchive(true) },
              ]}
            />
          ) : undefined
        }
      />

      {/* Mensagens */}
      <div ref={scroller} onScroll={onScroll} className="tt-chat-pattern tt-scroll min-h-0 flex-1 overflow-y-auto pb-3" aria-live="polite" aria-relevant="additions">
        {status === "loading" && <ChatSkeleton />}
        {status === "error" && <ErrorState onRetry={() => void load(true)} />}
        {status === "ready" && (
          <>
            {hasMore && (
              <div ref={olderSentinel} className="flex justify-center pt-3">
                <Button variant="outline" size="sm" loading={loadingOlder} onClick={loadOlder}>{t.chat.loadOlder}</Button>
              </div>
            )}
            {showHistoryNotice && (
              <p className="mx-auto mt-3 flex max-w-md items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-900/30 dark:text-amber-100">
                <Lock className="size-3.5 shrink-0" aria-hidden /> {t.chat.historyLimited}
              </p>
            )}
            {!hasMore && (
              <p className="mx-auto mt-4 flex w-fit max-w-[90%] items-center gap-1.5 rounded-lg bg-surface/90 px-3 py-1.5 text-center text-[11px] text-muted shadow-soft">
                <ShieldCheck className="size-3.5 shrink-0" aria-hidden /> {t.login.auditNotice}
              </p>
            )}
            {messages.length === 0 ? (
              <EmptyState title={t.chat.emptyTitle} body={t.chat.emptyBody} className="py-16" />
            ) : (
              grouped.map(({ m, newDay, firstInRun }) => (
                <Fragment key={m.id}>
                  {newDay && <DaySeparator at={m.created_at} />}
                  <MessageBubble
                    m={m}
                    mine={m.sender_id === profile?.id}
                    senderName={chat.people.get(m.sender_id)?.full_name}
                    showSender={type !== "direct" && firstInRun}
                    firstInRun={firstInRun}
                    selected={selected === m.id}
                    onSelect={() => setSelected((s) => (s === m.id ? null : m.id))}
                    onRetry={() => retry(m.id)}
                    onDiscard={() => setMessages((prev) => prev.filter((p) => p.id !== m.id))}
                    onDelete={() => setConfirmDelete(m.id)}
                    onOpenAttachment={() => m.attachment_path && void openAttachment(m.attachment_path)}
                    canInspectDeleted={isAdmin && !!m.deleted_at}
                    onOpenDeletedMenu={() => setDeletedMenu(m)}
                  />
                </Fragment>
              ))
            )}
          </>
        )}
      </div>

      {archived ? (
        <div role="status" className="flex flex-wrap items-center justify-center gap-2 border-t border-line bg-surface px-4 py-3 pb-safe text-center text-sm text-muted">
          <Archive className="size-4 shrink-0" aria-hidden />
          <span>{t.manage.archivedNotice(formatDateTime(conv!.archived_at!, locale))}</span>
          {isAdmin && (
            <Button variant="outline" size="sm" loading={archiving} onClick={() => void toggleArchive(false)} icon={<ArchiveRestore className="size-4" />}>
              {t.manage.unarchive}
            </Button>
          )}
        </div>
      ) : readOnly ? (
        <div role="status" className="flex items-center justify-center gap-2 border-t border-line bg-surface px-4 py-3.5 pb-safe text-center text-sm text-muted">
          <Megaphone className="size-4 shrink-0 text-brand-600" aria-hidden />
          {t.manage.readOnlyNotice}
        </div>
      ) : (
        <Composer onSend={send} canAttach={canAttach} disabled={status === "error"} />
      )}

      <Modal
        open={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        title={t.chat.deleteConfirmTitle}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmDelete(null)}>{t.common.cancel}</Button>
            <Button variant="danger" loading={deleting} onClick={doDelete}>{t.common.delete}</Button>
          </>
        }
      >
        <p className="text-sm text-muted">{t.chat.deleteConfirmBody}</p>
      </Modal>

      <Modal
        open={!!deletedMenu}
        onClose={() => setDeletedMenu(null)}
        title={t.chat.deletedOptions}
      >
        <div className="space-y-3">
          <p className="text-sm text-muted">{t.chat.deletedMenuHelp}</p>
          <Button block variant="outline" icon={<Eye className="size-4" />}
            onClick={() => deletedMenu && void inspectDeleted(deletedMenu)}>
            {t.chat.viewDeletedOriginal}
          </Button>
          <Link href="/admin/auditoria"
            className="flex min-h-11 items-center justify-center rounded-xl px-3 text-sm font-semibold text-brand-700 hover:bg-brand-50 dark:text-brand-300"
            onClick={() => setDeletedMenu(null)}>
            {t.chat.openFullAudit}
          </Link>
        </div>
      </Modal>

      <Modal open={!!auditTarget} onClose={() => setAuditTarget(null)}
        title={t.chat.deletedDetails} size="md">
        {auditStatus === "loading" ? (
          <Spinner className="py-7" label={t.common.loading} />
        ) : auditStatus === "error" ? (
          <div className="space-y-3" role="alert">
            <p className="text-sm text-danger">{t.chat.deletedAuditError}</p>
            <Button variant="outline" onClick={() => auditTarget && void inspectDeleted(auditTarget)}>
              {t.common.retry}
            </Button>
          </div>
        ) : !auditRecord ? (
          <p className="text-sm text-muted">{t.chat.deletedAuditMissing}</p>
        ) : (
          <div className="space-y-4 text-sm">
            <p className="flex items-center gap-2 text-xs text-muted">
              <ShieldCheck className="size-4 shrink-0" aria-hidden />
              {t.chat.deletedAuditLogged}
            </p>
            <div className="space-y-1">
              <p className="font-semibold">{auditRecord.sender_name}</p>
              <p className="break-all text-xs text-muted">{auditRecord.sender_email}</p>
              <p className="text-xs text-muted">{t.chat.sentAt}: {formatDateTime(auditRecord.message_created_at, locale)}</p>
              {auditRecord.deleted_at && (
                <p className="text-xs text-muted">
                  {t.chat.deletedAt}: {formatDateTime(auditRecord.deleted_at, locale)}
                </p>
              )}
            </div>
            {auditRecord.body ? (
              <div className="whitespace-pre-wrap break-words rounded-xl border border-line bg-hover p-3">
                {auditRecord.body}
              </div>
            ) : !auditRecord.has_attachment ? (
              <p className="text-sm italic text-muted">{t.chat.deletedNoText}</p>
            ) : null}
            {auditRecord.has_attachment && (
              <Button block variant="outline" icon={<FileText className="size-4" />}
                onClick={() => void openAsyncUrl(
                  () => api.auditAttachmentUrl(auditRecord.event_id),
                ).catch(() => toast.show({ tone: "error", title: t.chat.downloadFailed }))}>
                {auditRecord.attachment_name || t.chat.download}
                {auditRecord.attachment_size !== null && (
                  <span className="text-xs font-normal text-muted">
                    {formatBytes(auditRecord.attachment_size)}
                  </span>
                )}
              </Button>
            )}
            <p className="break-all text-[11px] text-muted">
              {t.chat.auditHash}: {auditRecord.hash.slice(0, 16)}…
            </p>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={confirmArchive}
        title={t.manage.archiveConfirmTitle}
        body={t.manage.archiveConfirmBody}
        confirmLabel={type === "group" ? t.manage.archiveGroup : t.manage.archiveChannel}
        loading={archiving}
        onConfirm={() => void toggleArchive(true)}
        onCancel={() => setConfirmArchive(false)}
      />
    </section>
  );
}

function MobileBack({ href }: { href: string }) {
  const t = usePrefs().t;
  return (
    <div className="flex h-14 items-center bg-header px-1.5 text-white md:hidden">
      <Link href={href} aria-label={t.common.back} className="inline-flex size-11 items-center justify-center rounded-full hover:bg-white/15">
        <ArrowLeft className="size-6" />
      </Link>
    </div>
  );
}

export type { Message };
