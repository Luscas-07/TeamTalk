"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Hash, MessagesSquare, Plus, Search, Users, UserCog } from "lucide-react";
import type { CollectiveConversation, Profile } from "@/lib/data";
import { cn } from "@/lib/utils";
import { Page } from "@/components/shell/Page";
import { Avatar, Card, EmptyState, ErrorState, ListSkeleton, RoleBadge } from "@/components/ui/Display";
import { Button } from "@/components/ui/Button";
import { Field, Input, Textarea } from "@/components/ui/Form";
import { Modal } from "@/components/ui/Modal";
import { useSession } from "@/components/providers/SessionProvider";
import { usePrefs } from "@/components/providers/PreferencesProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { useChat } from "@/components/providers/ChatProvider";

const EXAMPLES: { type: "group" | "channel"; name: string }[] = [
  { type: "group", name: "Diretoria" },
  { type: "group", name: "Planejamento Estratégico" },
  { type: "group", name: "Inteligência de Mercado" },
  { type: "channel", name: "Projetos Estratégicos" },
  { type: "channel", name: "Comunicados Corporativos" },
];

function MemberPicker({ people, selected, onChange, excludeId }: { people: Profile[]; selected: Set<string>; onChange: (s: Set<string>) => void; excludeId?: string }) {
  const { t } = usePrefs();
  const [q, setQ] = useState("");
  const list = people.filter((p) => p.id !== excludeId && (!q || p.full_name.toLowerCase().includes(q.toLowerCase())));
  const toggle = (id: string) => {
    const n = new Set(selected);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    onChange(n);
  };
  return (
    <div>
      <div className="mb-2 flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.common.search} aria-label={t.common.search} className="h-10 pl-9" />
        </div>
        <Button type="button" variant="ghost" size="sm" onClick={() => onChange(new Set(list.map((p) => p.id)))}>{t.manageConv.selectAll}</Button>
      </div>
      <ul className="max-h-64 divide-y divide-line overflow-y-auto rounded-xl border border-line tt-scroll">
        {list.map((p) => (
          <li key={p.id}>
            <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-hover">
              <input type="checkbox" checked={selected.has(p.id)} onChange={() => toggle(p.id)} className="size-5 accent-brand-700" />
              <Avatar name={p.full_name} seed={p.id} size={32} />
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{p.full_name}</span>
              <RoleBadge role={p.role} />
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function ManageConversationsPage() {
  const { api, profile } = useSession();
  const { t } = usePrefs();
  const toast = useToast();
  const chat = useChat();
  const [items, setItems] = useState<CollectiveConversation[] | null>(null);
  const [people, setPeople] = useState<Profile[]>([]);
  const [error, setError] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [type, setType] = useState<"group" | "channel">("group");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [nameError, setNameError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [editing, setEditing] = useState<CollectiveConversation | null>(null);
  const [editSel, setEditSel] = useState<Set<string>>(new Set());

  const load = useCallback(() => {
    setError(false);
    Promise.all([api.listCollective(), api.listProfiles()])
      .then(([c, p]) => { setItems(c); setPeople(p); })
      .catch(() => setError(true));
  }, [api]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const existingNames = useMemo(() => new Set((items ?? []).map((i) => i.name.toLowerCase())), [items]);

  const openCreate = (preset?: { type: "group" | "channel"; name: string }) => {
    setType(preset?.type ?? "group");
    setName(preset?.name ?? "");
    setDescription("");
    setSelected(new Set());
    setNameError(null);
    setCreateOpen(true);
  };

  const create = async () => {
    if (name.trim().length < 2 || name.trim().length > 80) {
      setNameError(t.manageConv.nameError);
      return;
    }
    setSaving(true);
    try {
      await api.createCollective({ type, name: name.trim(), description: description.trim() || null, memberIds: [...selected] });
      toast.show({ tone: "success", title: t.manageConv.created, body: name.trim() });
      setCreateOpen(false);
      load();
      void chat.reload();
    } catch {
      toast.show({ tone: "error", title: t.common.errorGeneric });
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (c: CollectiveConversation) => {
    setEditing(c);
    setEditSel(new Set(c.member_ids.filter((id) => id !== profile?.id)));
  };

  const saveMembers = async () => {
    if (!editing) return;
    const before = new Set(editing.member_ids.filter((id) => id !== profile?.id));
    const add = [...editSel].filter((id) => !before.has(id));
    const remove = [...before].filter((id) => !editSel.has(id));
    setSaving(true);
    try {
      await api.setMembers(editing.id, add, remove);
      toast.show({ tone: "success", title: t.manageConv.membersSaved, body: editing.name });
      setEditing(null);
      load();
    } catch {
      toast.show({ tone: "error", title: t.common.errorGeneric });
    } finally {
      setSaving(false);
    }
  };

  const suggestions = EXAMPLES.filter((e) => !existingNames.has(e.name.toLowerCase()));

  return (
    <Page
      title={t.manageConv.title}
      subtitle={t.manageConv.subtitle}
      icon={<MessagesSquare className="size-5" />}
      backHref="/admin"
      width="lg"
      actions={<Button size="sm" icon={<Plus className="size-4" />} onClick={() => openCreate()} className="max-md:bg-white/15 max-md:shadow-none"><span className="max-md:sr-only">{t.manageConv.new}</span></Button>}
    >
      {suggestions.length > 0 && items && (
        <div className="mb-5">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">{t.manageConv.examples}</p>
          <div className="flex flex-wrap gap-2">
            {suggestions.map((s) => (
              <button key={s.name} onClick={() => openCreate(s)} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-dashed border-brand-300 bg-brand-50/60 px-3 text-sm font-medium text-brand-800 hover:bg-brand-50 dark:bg-brand-900/20 dark:text-brand-200">
                {s.type === "group" ? <Users className="size-3.5" aria-hidden /> : <Hash className="size-3.5" aria-hidden />}
                {s.name}
                <Plus className="size-3.5" aria-hidden />
              </button>
            ))}
          </div>
        </div>
      )}

      <Card className="overflow-hidden">
        {!items && !error && <ListSkeleton rows={4} />}
        {error && <ErrorState onRetry={load} />}
        {items && items.length === 0 && <EmptyState icon={<MessagesSquare className="size-7" />} title={t.manageConv.empty} />}
        <ul className="divide-y divide-line">
          {items?.map((c) => (
            <li key={c.id} className="flex items-center gap-3 px-4 py-3">
              <span className={cn("inline-flex size-11 shrink-0 items-center justify-center rounded-2xl", c.type === "group" ? "bg-brand-100 text-brand-800 dark:bg-brand-900/50 dark:text-brand-200" : "bg-ink text-white dark:bg-gray-700")}>
                {c.type === "group" ? <Users className="size-5" aria-hidden /> : <Hash className="size-5" aria-hidden />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{c.name}</p>
                <p className="truncate text-sm text-muted">
                  {c.type === "group" ? t.manageConv.group : t.manageConv.channel} · {t.common.members(c.member_ids.length)}
                  {c.description ? ` · ${c.description}` : ""}
                </p>
              </div>
              <Button variant="outline" size="sm" icon={<UserCog className="size-4" />} onClick={() => openEdit(c)}>
                <span className="max-sm:sr-only">{t.manageConv.manageMembers}</span>
              </Button>
            </li>
          ))}
        </ul>
      </Card>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={t.manageConv.new}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreateOpen(false)}>{t.common.cancel}</Button>
            <Button loading={saving} onClick={create}>{saving ? t.manageConv.creating : t.manageConv.create}</Button>
          </>
        }
      >
        <div className="space-y-4">
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">{t.manageConv.type}</legend>
            <div className="grid grid-cols-2 gap-2">
              {(["group", "channel"] as const).map((v) => (
                <label key={v} className={cn("flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border text-sm font-semibold", type === v ? "border-brand-700 bg-brand-50 text-brand-800 dark:bg-brand-900/40 dark:text-brand-100" : "border-line text-muted")}>
                  <input type="radio" className="sr-only" checked={type === v} onChange={() => setType(v)} />
                  {v === "group" ? <Users className="size-4" aria-hidden /> : <Hash className="size-4" aria-hidden />}
                  {v === "group" ? t.manageConv.group : t.manageConv.channel}
                </label>
              ))}
            </div>
          </fieldset>
          <Field label={t.manageConv.name} error={nameError}>
            {(p) => <Input {...p} value={name} onChange={(e) => { setName(e.target.value); setNameError(null); }} maxLength={80} />}
          </Field>
          <Field label={t.manageConv.description}>
            {(p) => <Textarea {...p} rows={2} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={280} />}
          </Field>
          <div>
            <p className="mb-1.5 text-sm font-medium">{t.manageConv.membersLabel} ({selected.size})</p>
            <MemberPicker people={people} selected={selected} onChange={setSelected} excludeId={profile?.id} />
          </div>
        </div>
      </Modal>

      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing ? `${t.manageConv.manageMembers} · ${editing.name}` : ""}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditing(null)}>{t.common.cancel}</Button>
            <Button loading={saving} onClick={saveMembers}>{t.common.save}</Button>
          </>
        }
      >
        <MemberPicker people={people} selected={editSel} onChange={setEditSel} excludeId={profile?.id} />
      </Modal>
    </Page>
  );
}
