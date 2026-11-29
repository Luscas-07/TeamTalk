"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Archive, ArchiveRestore, CalendarDays, FileSearch, History, Megaphone, MessageCircleOff, Pencil, ShieldCheck, UserMinus, UserPlus,
} from "lucide-react";
import type { AdminAction, CollectiveConversation, CollectiveInput, ConversationType, Member, Profile } from "@/lib/data";
import { cn, formatDateTime, sectionBase } from "@/lib/utils";
import { useSession } from "../providers/SessionProvider";
import { usePrefs } from "../providers/PreferencesProvider";
import { useToast } from "../providers/ToastProvider";
import { useChat } from "../providers/ChatProvider";
import { SubpageHeader } from "../shell/SubpageHeader";
import { Avatar, Card, EmptyState, ErrorState, Notice, RoleBadge, Skeleton } from "../ui/Display";
import { Button } from "../ui/Button";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { CollectiveForm } from "./CollectiveForm";
import { MemberPicker } from "./MemberPicker";
import { conversationTitle } from "./ConversationList";

type Status = "loading" | "ready" | "error" | "not_found";

/**
 * Informações de uma conversa. Para o Administrador, concentra a gestão de
 * grupos e canais: editar, participantes, publicação, arquivamento e auditoria.
 * Todas as ações são validadas novamente no banco (RPC + RLS).
 */
export function ConversationDetails({ id, kind }: { id: string; kind: ConversationType }) {
  const { api, profile } = useSession();
  const { t, locale } = usePrefs();
  const toast = useToast();
  const chat = useChat();
  const summary = chat.conversations.find((c) => c.id === id) ?? null;
  const isAdmin = profile?.role === "admin";
  const collectiveKind = kind !== "direct";

  const [status, setStatus] = useState<Status>("loading");
  const [info, setInfo] = useState<CollectiveConversation | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [people, setPeople] = useState<Profile[]>([]);
  const [log, setLog] = useState<AdminAction[] | null>(null);
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [toAdd, setToAdd] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<null | "edit" | "add" | "remove" | "archive">(null);
  const [removeTarget, setRemoveTarget] = useState<Member | null>(null);
  const [confirmArchive, setConfirmArchive] = useState(false);

  const load = useCallback(async () => {
    try {
      const [coll, mem] = await Promise.all([
        collectiveKind ? api.getCollective(id) : Promise.resolve(null),
        api.listMembers(id),
      ]);
      if ((collectiveKind && !coll) || mem.length === 0) {
        setStatus("not_found");
        return;
      }
      setInfo(coll);
      setMembers(mem);
      setStatus("ready");
      if (isAdmin && collectiveKind) {
        api.listProfiles().then(setPeople).catch(() => undefined);
        api.adminRecentActions(200).then((all) => setLog(all.filter((a) => a.target_id === id).slice(0, 8))).catch(() => setLog([]));
      }
    } catch {
      setStatus("error");
    }
  }, [api, id, collectiveKind, isAdmin]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const base = sectionBase(kind);
  const backHref = summary ? `${base}/${id}` : isAdmin && collectiveKind ? "/admin/conversas" : base;
  const archived = !!info?.archived_at;
  const canManage = isAdmin && collectiveKind && !archived;
  const memberIds = useMemo(() => new Set(members.map((m) => m.user_id)), [members]);
  const candidates = useMemo(() => people.filter((p) => !memberIds.has(p.id)), [people, memberIds]);

  const headerTitle = kind === "group" ? t.manage.groupDetails : kind === "channel" ? t.manage.channelDetails : t.manage.chatDetails;
  const name = info?.name ?? (summary ? conversationTitle(summary) : "");

  const afterChange = async (message: string) => {
    toast.show({ tone: "success", title: message });
    await load();
    void chat.reload();
  };

  const saveEdit = async (input: CollectiveInput) => {
    setBusy("edit");
    try {
      await api.updateCollective(id, input);
      setEditing(false);
      await afterChange(t.manage.saved);
    } catch {
      toast.show({ tone: "error", title: t.common.errorGeneric });
    } finally {
      setBusy(null);
    }
  };

  const addMembers = async () => {
    if (!toAdd.size) return;
    setBusy("add");
    try {
      await api.setMembers(id, [...toAdd], []);
      setToAdd(new Set());
      setAdding(false);
      await afterChange(t.manage.added);
    } catch {
      toast.show({ tone: "error", title: t.common.errorGeneric });
    } finally {
      setBusy(null);
    }
  };

  const removeMember = async () => {
    if (!removeTarget) return;
    setBusy("remove");
    try {
      await api.setMembers(id, [], [removeTarget.user_id]);
      setRemoveTarget(null);
      await afterChange(t.manage.removed);
    } catch {
      toast.show({ tone: "error", title: t.common.errorGeneric });
    } finally {
      setBusy(null);
    }
  };

  const toggleArchive = async (value: boolean) => {
    setBusy("archive");
    try {
      await api.setArchived(id, value);
      setConfirmArchive(false);
      await afterChange(value ? t.manage.archivedToast : t.manage.unarchivedToast);
    } catch {
      toast.show({ tone: "error", title: t.common.errorGeneric });
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="flex h-full min-h-0 flex-col bg-bg">
      <SubpageHeader title={headerTitle} subtitle={name} backHref={backHref} />

      <div className="tt-scroll min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-2xl space-y-4 px-4 py-5 md:py-8">
          {status === "loading" && (
            <Card className="space-y-3 p-6">
              <Skeleton className="mx-auto size-20 rounded-3xl" />
              <Skeleton className="mx-auto h-5 w-1/2" />
              <Skeleton className="mx-auto h-4 w-2/3" />
            </Card>
          )}
          {status === "error" && <ErrorState onRetry={() => void load()} />}
          {status === "not_found" && (
            <EmptyState
              icon={<MessageCircleOff className="size-7" />}
              title={t.manage.notFound}
              action={<Link href={base}><Button variant="outline">{t.common.back}</Button></Link>}
            />
          )}

          {status === "ready" && (
            <>
              {/* Identificação */}
              <Card className="flex flex-col items-center px-5 py-6 text-center">
                <Avatar name={name || null} seed={summary?.other_user_id ?? id} kind={kind} size={80} />
                <h2 className="mt-3 break-words text-xl font-bold">{name}</h2>
                {info?.description && <p className="mt-1 max-w-md break-words text-[15px] text-muted">{info.description}</p>}
                <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs">
                  {collectiveKind && (
                    <span className="rounded-full bg-hover px-2.5 py-1 font-semibold text-muted">
                      {kind === "group" ? t.list.group : t.list.channel} · {t.common.members(members.length)}
                    </span>
                  )}
                  {info?.posting_policy === "admins" && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-1 font-semibold text-brand-800 dark:bg-brand-900/40 dark:text-brand-200">
                      <Megaphone className="size-3.5" aria-hidden /> {t.manage.postingAdmins}
                    </span>
                  )}
                  {archived && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 font-semibold text-amber-900 dark:bg-amber-900/40 dark:text-amber-100">
                      <Archive className="size-3.5" aria-hidden /> {t.common.archived}
                    </span>
                  )}
                </div>
                {info && (
                  <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-muted">
                    <CalendarDays className="size-3.5" aria-hidden /> {t.manage.createdOn(formatDateTime(info.created_at, locale))}
                  </p>
                )}
                {canManage && !editing && (
                  <Button variant="outline" size="sm" className="mt-4" icon={<Pencil className="size-4" />} onClick={() => setEditing(true)}>
                    {t.manage.edit}
                  </Button>
                )}
              </Card>

              {archived && info?.archived_at && (
                <Notice tone="warn" icon={<Archive className="size-4" />}>{t.manage.archivedNotice(formatDateTime(info.archived_at, locale))}</Notice>
              )}

              {/* Edição inline (sem modal) */}
              {editing && info && (
                <Card className="p-5">
                  <h3 className="mb-4 font-semibold">{t.manage.edit}</h3>
                  <CollectiveForm
                    kind={info.type}
                    initial={{ name: info.name, description: info.description, posting_policy: info.posting_policy }}
                    submitLabel={t.manage.saveChanges}
                    busy={busy === "edit"}
                    onSubmit={(i) => void saveEdit(i)}
                    onCancel={() => setEditing(false)}
                  />
                </Card>
              )}

              {/* Participantes */}
              <Card className="overflow-hidden">
                <div className="flex items-center justify-between gap-2 px-4 pb-2 pt-4">
                  <h3 className="min-w-0 font-semibold">
                    {t.manage.members} <span className="font-normal text-muted">({members.length})</span>
                  </h3>
                  {canManage && !adding && (
                    <Button variant="secondary" size="sm" className="shrink-0" aria-label={t.manage.addMembers} icon={<UserPlus className="size-4" />} onClick={() => setAdding(true)}>
                      <span className="sm:hidden">{t.manage.addSelected(0)}</span>
                      <span className="hidden sm:inline">{t.manage.addMembers}</span>
                    </Button>
                  )}
                </div>

                {adding && (
                  <div className="border-y border-line bg-surface-2 px-4 py-4">
                    <MemberPicker people={candidates} selected={toAdd} onChange={setToAdd} emptyText={t.manage.noCandidates} />
                    <div className="mt-3 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                      <Button variant="ghost" onClick={() => { setAdding(false); setToAdd(new Set()); }}>{t.common.cancel}</Button>
                      <Button disabled={!toAdd.size} loading={busy === "add"} onClick={() => void addMembers()} icon={<UserPlus className="size-4" />}>
                        {t.manage.addSelected(toAdd.size)}
                      </Button>
                    </div>
                  </div>
                )}

                <ul className="divide-y divide-line">
                  {members.map((m) => (
                    <li key={m.user_id} className="flex min-h-16 items-center gap-3 px-4 py-2.5">
                      <Avatar name={m.full_name} seed={m.user_id} size={42} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[15px] font-semibold">
                          {m.full_name}
                          {m.user_id === profile?.id && <span className="font-normal text-muted"> ({t.manage.you})</span>}
                        </p>
                        <p className="truncate text-xs text-muted">{m.email}</p>
                        {isAdmin && m.role === "guest" && (
                          <Link href="/admin/permissoes" className="text-xs font-semibold text-brand-700 hover:underline dark:text-brand-300">
                            {t.manage.guestPermissions}
                          </Link>
                        )}
                      </div>
                      <RoleBadge role={m.role} className="max-[380px]:hidden" />
                      {canManage && m.user_id !== profile?.id && (
                        <button
                          type="button"
                          onClick={() => setRemoveTarget(m)}
                          aria-label={`${t.manage.remove} ${m.full_name}`}
                          title={t.manage.remove}
                          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-red-50 hover:text-danger dark:hover:bg-red-900/30"
                        >
                          <UserMinus className="size-5" aria-hidden />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </Card>

              {/* Administração: auditoria e alterações */}
              {isAdmin && collectiveKind && (
                <Card className="overflow-hidden">
                  <h3 className="flex items-center gap-2 px-4 pb-1 pt-4 font-semibold">
                    <ShieldCheck className="size-4 text-brand-600" aria-hidden /> {t.manage.adminArea}
                  </h3>
                  <Link
                    href={`/admin/auditoria?conversa=${encodeURIComponent(id)}`}
                    className="flex min-h-12 items-center gap-3 px-4 text-[15px] font-medium text-brand-800 hover:bg-hover dark:text-brand-200"
                  >
                    <FileSearch className="size-5" aria-hidden /> {t.manage.viewInAudit}
                  </Link>
                  <div className="border-t border-line px-4 py-3">
                    <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-muted">
                      <History className="size-4" aria-hidden /> {t.manage.changeLog}
                    </p>
                    {log === null ? (
                      <Skeleton className="h-10 w-full" />
                    ) : log.length === 0 ? (
                      <p className="text-sm text-muted">{t.manage.noChanges}</p>
                    ) : (
                      <ul className="space-y-1.5">
                        {log.map((a) => (
                          <li key={a.id} className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                            <span>
                              <strong>{a.actor_name ?? t.admin.system}</strong> {t.admin.actions[a.action] ?? a.action}
                            </span>
                            <time className="text-xs text-muted">{formatDateTime(a.occurred_at, locale)}</time>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </Card>
              )}

              {/* Arquivamento (no lugar de exclusão) */}
              {isAdmin && collectiveKind && info && (
                <Card className="p-4">
                  <h3 className="mb-1 font-semibold">{t.manage.archiveSection}</h3>
                  <p className="mb-3 text-sm text-muted">{t.manage.noDeleteNotice}</p>
                  {archived ? (
                    <Button variant="outline" loading={busy === "archive"} icon={<ArchiveRestore className="size-4" />} onClick={() => void toggleArchive(false)}>
                      {t.manage.unarchive}
                    </Button>
                  ) : (
                    <Button variant="outline" className={cn("text-danger")} icon={<Archive className="size-4" />} onClick={() => setConfirmArchive(true)}>
                      {kind === "group" ? t.manage.archiveGroup : t.manage.archiveChannel}
                    </Button>
                  )}
                </Card>
              )}
            </>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={!!removeTarget}
        title={removeTarget ? t.manage.removeConfirmTitle(removeTarget.full_name) : ""}
        body={t.manage.removeConfirmBody}
        confirmLabel={t.manage.remove}
        loading={busy === "remove"}
        onConfirm={() => void removeMember()}
        onCancel={() => setRemoveTarget(null)}
      />
      <ConfirmDialog
        open={confirmArchive}
        title={t.manage.archiveConfirmTitle}
        body={t.manage.archiveConfirmBody}
        confirmLabel={kind === "group" ? t.manage.archiveGroup : t.manage.archiveChannel}
        loading={busy === "archive"}
        onConfirm={() => void toggleArchive(true)}
        onCancel={() => setConfirmArchive(false)}
      />
    </section>
  );
}
