"use client";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Ban, Eye, FileSearch, FileText, Fingerprint, Hash, Link2, ListChecks, Search, ShieldAlert, ShieldCheck, Users, MessageCircle } from "lucide-react";
import type { AuditAccessEntry, AuditRecord, Profile } from "@/lib/data";
import { cn, formatBytes, formatDateTime, openAsyncUrl } from "@/lib/utils";
import { Page } from "@/components/shell/Page";
import { Avatar, Card, EmptyState, ErrorState, ListSkeleton, Notice } from "@/components/ui/Display";
import { Button } from "@/components/ui/Button";
import { Checkbox, Field, Input, Select } from "@/components/ui/Form";
import { useSession } from "@/components/providers/SessionProvider";
import { usePrefs } from "@/components/providers/PreferencesProvider";
import { useToast } from "@/components/providers/ToastProvider";

type Tab = "messages" | "access" | "integrity";
const PAGE = 50;

export default function AuditPage() {
  return (
    <Suspense>
      <AuditScreen />
    </Suspense>
  );
}

function AuditScreen() {
  // Atalho vindo dos detalhes de um grupo/canal: filtro pré-preenchido.
  const initialConversation = useSearchParams().get("conversa") ?? "";
  const { t } = usePrefs();
  const [tab, setTab] = useState<Tab>("messages");
  const tabs: { id: Tab; label: string; icon: typeof Search }[] = [
    { id: "messages", label: t.audit.tabMessages, icon: FileSearch },
    { id: "access", label: t.audit.tabAccess, icon: ListChecks },
    { id: "integrity", label: t.audit.tabIntegrity, icon: Fingerprint },
  ];
  return (
    <Page title={t.audit.title} subtitle={t.audit.subtitle} icon={<FileSearch className="size-5" />} backHref="/admin" width="xl">
      <Notice tone="warn" icon={<Eye className="size-4" />} className="mb-4">{t.audit.accessNotice}</Notice>
      <div role="tablist" className="mb-4 flex gap-1 overflow-x-auto rounded-2xl bg-hover p-1">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={cn("inline-flex h-10 flex-1 shrink-0 items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold transition", tab === id ? "bg-surface text-fg shadow-soft" : "text-muted hover:text-fg")}
          >
            <Icon className="size-4" aria-hidden /> {label}
          </button>
        ))}
      </div>
      {tab === "messages" && <MessagesTab initialConversation={initialConversation} />}
      {tab === "access" && <AccessTab />}
      {tab === "integrity" && <IntegrityTab />}
    </Page>
  );
}

function MessagesTab({ initialConversation }: { initialConversation: string }) {
  const { api } = useSession();
  const { t, locale } = usePrefs();
  const toast = useToast();
  const [convs, setConvs] = useState<{ id: string; type: string; name: string | null }[]>([]);
  const [people, setPeople] = useState<Profile[]>([]);
  const [conversationId, setConversationId] = useState(initialConversation);
  const [senderId, setSenderId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [query, setQuery] = useState("");
  const [onlyDeleted, setOnlyDeleted] = useState(false);
  const [rows, setRows] = useState<AuditRecord[] | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [hasMore, setHasMore] = useState(false);

  useEffect(() => {
    Promise.all([api.auditConversations(), api.listProfiles()])
      .then(([c, p]) => { setConvs(c); setPeople(p); })
      .catch(() => undefined);
  }, [api]);

  const run = async (offset = 0) => {
    setStatus("loading");
    try {
      const res = await api.auditSearch({
        conversationId: conversationId || null,
        senderId: senderId || null,
        from: from ? new Date(`${from}T00:00:00`).toISOString() : null,
        to: to ? new Date(new Date(`${to}T00:00:00`).getTime() + 86_400_000).toISOString() : null,
        query: query || null,
        onlyDeleted,
        limit: PAGE,
        offset,
      });
      setRows((prev) => (offset ? [...(prev ?? []), ...res] : res));
      setHasMore(res.length === PAGE);
      setStatus("idle");
    } catch {
      setStatus("error");
    }
  };

  const openAttachment = (eventId: number) =>
    openAsyncUrl(() => api.auditAttachmentUrl(eventId)).catch(() => toast.show({ tone: "error", title: t.chat.downloadFailed }));

  const convIcon = (type: string) => (type === "group" ? Users : type === "channel" ? Hash : MessageCircle);

  return (
    <>
      <Card className="mb-4 p-4">
        <form
          onSubmit={(e) => { e.preventDefault(); void run(0); }}
          className="grid gap-3 md:grid-cols-2 lg:grid-cols-3"
        >
          <Field label={t.audit.conversation}>
            {(p) => (
              <Select {...p} value={conversationId} onChange={(e) => setConversationId(e.target.value)}>
                <option value="">{t.audit.anyConversation}</option>
                {convs.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.type === "direct" ? "1:1 · " : c.type === "group" ? `${t.list.group} · ` : `${t.list.channel} · `}
                    {c.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label={t.audit.sender}>
            {(p) => (
              <Select {...p} value={senderId} onChange={(e) => setSenderId(e.target.value)}>
                <option value="">{t.audit.anySender}</option>
                {people.map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}
              </Select>
            )}
          </Field>
          <Field label={t.audit.text}>
            {(p) => <Input {...p} value={query} onChange={(e) => setQuery(e.target.value)} type="search" />}
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t.audit.from}>{(p) => <Input {...p} type="date" value={from} onChange={(e) => setFrom(e.target.value)} />}</Field>
            <Field label={t.audit.to}>{(p) => <Input {...p} type="date" value={to} onChange={(e) => setTo(e.target.value)} />}</Field>
          </div>
          <div className="flex items-end">
            <Checkbox checked={onlyDeleted} onChange={setOnlyDeleted} label={t.audit.onlyDeleted} />
          </div>
          <div className="flex items-end justify-end">
            <Button type="submit" loading={status === "loading"} icon={<Search className="size-4" />} block className="md:w-auto">
              {status === "loading" ? t.audit.searching : t.audit.searchBtn}
            </Button>
          </div>
        </form>
      </Card>

      {status === "error" && <ErrorState onRetry={() => void run(0)} />}
      {rows === null && status === "idle" && (
        <Card><EmptyState icon={<ShieldCheck className="size-7" />} title={t.audit.title} body={t.audit.startHint} /></Card>
      )}
      {rows !== null && (
        <>
          <p className="mb-2 text-sm font-medium text-muted">{t.audit.results(rows.length)}</p>
          <Card className="overflow-hidden">
            {rows.length === 0 ? (
              <EmptyState title={t.audit.empty} />
            ) : (
              <ul className="divide-y divide-line">
                {rows.map((r) => {
                  const Icon = convIcon(r.conversation_type);
                  return (
                    <li key={r.event_id} className={cn("px-4 py-3.5", r.deleted_at && "bg-red-50/60 dark:bg-red-900/10")}>
                      <div className="flex items-start gap-3">
                        <Avatar name={r.sender_name} seed={r.sender_id} size={38} />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                            <span className="font-semibold">{r.sender_name}</span>
                            <span className="text-xs text-muted">{r.sender_email}</span>
                            <time className="ml-auto text-xs text-muted">{formatDateTime(r.message_created_at, locale)}</time>
                          </div>
                          <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-muted">
                            <Icon className="size-3.5" aria-hidden /> {r.conversation_name}
                          </p>
                          {r.body && <p className="mt-1.5 whitespace-pre-wrap break-words text-[15px]">{r.body}</p>}
                          {r.has_attachment && (
                            <button onClick={() => openAttachment(r.event_id)} className="mt-2 inline-flex max-w-full items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-sm hover:bg-hover">
                              <FileText className="size-4 shrink-0 text-brand-700" aria-hidden />
                              <span className="truncate font-medium">{r.attachment_name}</span>
                              <span className="shrink-0 text-xs text-muted">{formatBytes(r.attachment_size)}</span>
                              <Link2 className="size-3.5 shrink-0 text-muted" aria-label={t.audit.openAttachment} />
                            </button>
                          )}
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            {r.deleted_at && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-800 dark:bg-red-900/40 dark:text-red-200">
                                <Ban className="size-3" aria-hidden /> {t.audit.deletedAt(formatDateTime(r.deleted_at, locale))}
                              </span>
                            )}
                            <code className="truncate rounded bg-hover px-1.5 py-0.5 text-[10px] text-muted" title={r.hash}>
                              {t.audit.hash}: {r.hash.slice(0, 16)}…
                            </code>
                          </div>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
          {hasMore && (
            <div className="mt-4 flex justify-center">
              <Button variant="outline" loading={status === "loading"} onClick={() => run(rows.length)}>{t.audit.loadMore}</Button>
            </div>
          )}
        </>
      )}
    </>
  );
}

function AccessTab() {
  const { api } = useSession();
  const { t, locale } = usePrefs();
  const [rows, setRows] = useState<AuditAccessEntry[] | null>(null);
  const [error, setError] = useState(false);
  const load = useCallback(() => {
    setError(false);
    api.auditAccessLog(200).then(setRows).catch(() => setError(true));
  }, [api]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  return (
    <Card className="overflow-hidden">
      {!rows && !error && <ListSkeleton rows={5} />}
      {error && <ErrorState onRetry={load} />}
      {rows && rows.length === 0 && <EmptyState title={t.audit.accessEmpty} />}
      {rows && rows.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-surface-2 text-xs uppercase tracking-wide text-muted">
              <tr>
                <th scope="col" className="px-4 py-2.5 font-semibold">#</th>
                <th scope="col" className="px-4 py-2.5 font-semibold">{t.audit.colWhen}</th>
                <th scope="col" className="px-4 py-2.5 font-semibold">{t.audit.colAdmin}</th>
                <th scope="col" className="px-4 py-2.5 font-semibold">{t.audit.colAction}</th>
                <th scope="col" className="px-4 py-2.5 font-semibold">{t.audit.colFilters}</th>
                <th scope="col" className="px-4 py-2.5 text-right font-semibold">{t.audit.colCount}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-2.5 text-muted">{r.id}</td>
                  <td className="whitespace-nowrap px-4 py-2.5">{formatDateTime(r.accessed_at, locale)}</td>
                  <td className="px-4 py-2.5">{r.admin_email}</td>
                  <td className="px-4 py-2.5 font-medium">{t.audit.actionsMap[r.action] ?? r.action}</td>
                  <td className="max-w-[260px] truncate px-4 py-2.5 font-mono text-xs text-muted" title={JSON.stringify(r.filters)}>
                    {Object.keys(r.filters ?? {}).length ? JSON.stringify(r.filters) : "—"}
                  </td>
                  <td className="px-4 py-2.5 text-right">{r.result_count ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function IntegrityTab() {
  const { api } = useSession();
  const { t } = usePrefs();
  const [result, setResult] = useState<{ ok: boolean; checked: number; first_invalid_seq: number | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const verify = async () => {
    setBusy(true);
    setError(false);
    try {
      setResult(await api.auditVerify());
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card className="p-6">
      <div className="flex flex-col items-start gap-4">
        <p className="text-sm text-muted">{t.audit.integrityHelp}</p>
        <Button onClick={verify} loading={busy} icon={<Fingerprint className="size-4" />}>{busy ? t.audit.verifying : t.audit.verify}</Button>
        {error && <Notice tone="danger">{t.common.errorGeneric}</Notice>}
        {result && (
          <Notice tone={result.ok ? "info" : "danger"} icon={result.ok ? <ShieldCheck className="size-4" /> : <ShieldAlert className="size-4" />}>
            <strong>{result.ok ? t.audit.verifyOk(result.checked) : t.audit.verifyFail(result.first_invalid_seq ?? 0)}</strong>
          </Notice>
        )}
      </div>
    </Card>
  );
}
