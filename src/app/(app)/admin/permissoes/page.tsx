"use client";
import { useCallback, useEffect, useState } from "react";
import { Hash, ShieldCheck, Users, UserX } from "lucide-react";
import type { CollectiveConversation, GuestPermissionFlag, GuestPermissions, Profile } from "@/lib/data";
import { cn } from "@/lib/utils";
import { Page } from "@/components/shell/Page";
import { Avatar, Card, EmptyState, ErrorState, ListSkeleton } from "@/components/ui/Display";
import { Button } from "@/components/ui/Button";
import { Switch } from "@/components/ui/Form";
import { useSession } from "@/components/providers/SessionProvider";
import { usePrefs } from "@/components/providers/PreferencesProvider";
import { useToast } from "@/components/providers/ToastProvider";

const FLAGS: GuestPermissionFlag[] = ["can_start_direct", "can_send_attachments", "can_view_prior_history"];

interface Data { guests: Profile[]; perms: Map<string, GuestPermissions>; collective: CollectiveConversation[] }

export default function PermissionsPage() {
  const { api } = useSession();
  const { t } = usePrefs();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState(false);

  const load = useCallback(() => {
    setError(false);
    Promise.all([api.listProfiles(), api.listGuestPermissions(), api.listCollective()])
      .then(([profiles, perms, collective]) =>
        setData({ guests: profiles.filter((p) => p.role === "guest"), perms: new Map(perms.map((p) => [p.user_id, p])), collective }),
      )
      .catch(() => setError(true));
  }, [api]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  return (
    <Page title={t.permissions.title} subtitle={t.permissions.subtitle} icon={<ShieldCheck className="size-5" />} backHref="/admin" width="lg">
      {!data && !error && <Card><ListSkeleton rows={3} /></Card>}
      {error && <ErrorState onRetry={load} />}
      {data && data.guests.length === 0 && <Card><EmptyState icon={<UserX className="size-7" />} title={t.permissions.empty} /></Card>}
      <div className="space-y-4">
        {data?.guests.map((g) => (
          <GuestCard
            key={g.id}
            guest={g}
            initial={data.perms.get(g.id) ?? { user_id: g.id, can_start_direct: false, can_send_attachments: false, can_view_prior_history: false }}
            collective={data.collective}
            onSaved={load}
          />
        ))}
      </div>
    </Page>
  );
}

function GuestCard({ guest, initial, collective, onSaved }: { guest: Profile; initial: GuestPermissions; collective: CollectiveConversation[]; onSaved: () => void }) {
  const { api } = useSession();
  const { t } = usePrefs();
  const toast = useToast();
  const [perms, setPerms] = useState(initial);
  const initialMembership = new Set(collective.filter((c) => c.member_ids.includes(guest.id)).map((c) => c.id));
  const [membership, setMembership] = useState<Set<string>>(initialMembership);
  const [saving, setSaving] = useState(false);

  const dirty =
    FLAGS.some((f) => perms[f] !== initial[f]) ||
    membership.size !== initialMembership.size ||
    [...membership].some((id) => !initialMembership.has(id));

  const toggleConv = (id: string) =>
    setMembership((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const save = async () => {
    setSaving(true);
    try {
      if (FLAGS.some((f) => perms[f] !== initial[f])) await api.setGuestPermissions(perms);
      for (const c of collective) {
        const was = initialMembership.has(c.id);
        const now = membership.has(c.id);
        if (was !== now) await api.setMembers(c.id, now ? [guest.id] : [], now ? [] : [guest.id]);
      }
      toast.show({ tone: "success", title: t.permissions.saved, body: guest.full_name });
      onSaved();
    } catch {
      toast.show({ tone: "error", title: t.common.errorGeneric });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="p-4 md:p-5">
      <div className="mb-3 flex items-center gap-3">
        <Avatar name={guest.full_name} seed={guest.id} size={44} />
        <div className="min-w-0">
          <p className="truncate font-semibold">{guest.full_name}</p>
          <p className="truncate text-sm text-muted">{guest.email}</p>
        </div>
      </div>
      <div className="grid gap-x-8 md:grid-cols-2">
        <div className="divide-y divide-line">
          {FLAGS.map((f) => (
            <Switch key={f} checked={perms[f]} onChange={(v) => setPerms((p) => ({ ...p, [f]: v }))} label={t.guestPerms[f]} />
          ))}
        </div>
        <div className="mt-3 md:mt-0">
          <p className="mb-2 text-sm font-medium">{t.permissions.memberships}</p>
          {collective.length === 0 ? (
            <p className="text-sm text-muted">{t.permissions.noCollective}</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {collective.map((c) => {
                const on = membership.has(c.id);
                const Icon = c.type === "group" ? Users : Hash;
                return (
                  <button
                    key={c.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggleConv(c.id)}
                    className={cn(
                      "inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-sm font-medium transition",
                      on ? "border-brand-700 bg-brand-700 text-white" : "border-line bg-surface text-muted hover:text-fg",
                    )}
                  >
                    <Icon className="size-3.5" aria-hidden /> {c.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
      <div className="mt-4 flex justify-end">
        <Button size="sm" disabled={!dirty} loading={saving} onClick={save}>{t.common.save}</Button>
      </div>
    </Card>
  );
}
