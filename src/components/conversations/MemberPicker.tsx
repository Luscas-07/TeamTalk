"use client";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import type { Profile } from "@/lib/data";
import { Avatar, RoleBadge } from "../ui/Display";
import { Input } from "../ui/Form";
import { useT } from "../providers/PreferencesProvider";

/** Seleção de participantes com busca. Reutilizada em criação e gestão. */
export function MemberPicker({
  people, selected, onChange, emptyText,
}: { people: Profile[]; selected: Set<string>; onChange: (s: Set<string>) => void; emptyText?: string }) {
  const t = useT();
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    return people.filter((p) => !term || p.full_name.toLowerCase().includes(term) || p.email.toLowerCase().includes(term));
  }, [people, q]);

  const toggle = (id: string) => {
    const n = new Set(selected);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    onChange(n);
  };
  const allSelected = list.length > 0 && list.every((p) => selected.has(p.id));

  if (!people.length) return <p className="rounded-xl border border-dashed border-line px-4 py-5 text-center text-sm text-muted">{emptyText ?? t.newChat.noPeopleTitle}</p>;

  return (
    <div>
      <div className="mb-2 flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.newChat.searchPeople} aria-label={t.newChat.searchPeople} type="search" className="pl-9" />
        </div>
        <button
          type="button"
          onClick={() => {
            const n = new Set(selected);
            list.forEach((p) => (allSelected ? n.delete(p.id) : n.add(p.id)));
            onChange(n);
          }}
          className="h-11 shrink-0 rounded-xl px-3 text-sm font-semibold text-brand-700 hover:bg-brand-50 dark:text-brand-300 dark:hover:bg-brand-900/30"
        >
          {t.manageConv.selectAll}
        </button>
      </div>
      <ul className="tt-scroll max-h-72 divide-y divide-line overflow-y-auto rounded-xl border border-line">
        {list.length === 0 && <li className="px-4 py-5 text-center text-sm text-muted">{t.newChat.noResults(q)}</li>}
        {list.map((p) => (
          <li key={p.id}>
            <label className="flex min-h-14 cursor-pointer items-center gap-3 px-3 py-2 hover:bg-hover">
              <input type="checkbox" checked={selected.has(p.id)} onChange={() => toggle(p.id)} className="size-5 shrink-0 accent-brand-700" />
              <Avatar name={p.full_name} seed={p.id} size={36} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{p.full_name}</span>
                <span className="block truncate text-xs text-muted">{p.email}</span>
              </span>
              <RoleBadge role={p.role} className="max-[360px]:hidden" />
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}
