"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, Clock, KeyRound, Search, ShieldCheck, UserPlus, Users, Wand2, Copy } from "lucide-react";
import { MIN_PASSWORD_LENGTH, type Profile, type Role } from "@/lib/data";
import { cn, generatePassword } from "@/lib/utils";
import { Page } from "@/components/shell/Page";
import { Avatar, Card, EmptyState, ErrorState, ListSkeleton, Notice, RoleBadge } from "@/components/ui/Display";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Form";
import { Modal } from "@/components/ui/Modal";
import { useSession } from "@/components/providers/SessionProvider";
import { usePrefs } from "@/components/providers/PreferencesProvider";
import { useToast } from "@/components/providers/ToastProvider";

export default function UsersPage() {
  const { api } = useSession();
  const { t } = usePrefs();
  const toast = useToast();
  const [users, setUsers] = useState<Profile[] | null>(null);
  const [error, setError] = useState(false);
  const [query, setQuery] = useState("");
  const [role, setRole] = useState<Role | "all">("all");
  const [target, setTarget] = useState<Profile | null>(null);
  const [password, setPassword] = useState("");
  const [pwError, setPwError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    setError(false);
    api.listProfiles().then(setUsers).catch(() => setError(true));
  }, [api]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (users ?? [])
      .filter((u) => role === "all" || u.role === role)
      .filter((u) => !q || u.full_name.toLowerCase().includes(q) || u.email.includes(q));
  }, [users, query, role]);

  const openChange = (u: Profile) => {
    setTarget(u);
    setPassword("");
    setPwError(null);
  };

  const savePassword = async () => {
    if (!target) return;
    if (password.length < MIN_PASSWORD_LENGTH) {
      setPwError(t.users.errors.password);
      return;
    }
    setSaving(true);
    try {
      await api.changePassword(target.id, password);
      toast.show({ tone: "success", title: t.users.passwordChanged });
      setTarget(null);
    } catch {
      toast.show({ tone: "error", title: t.common.errorGeneric });
    } finally {
      setSaving(false);
      setPassword("");
    }
  };

  const filters: { value: Role | "all"; label: string }[] = [
    { value: "all", label: t.users.all },
    { value: "admin", label: t.roles.admin },
    { value: "collaborator", label: t.roles.collaborator },
    { value: "guest", label: t.roles.guest },
  ];

  return (
    <Page
      title={t.users.title}
      subtitle={t.users.subtitle}
      icon={<Users className="size-5" />}
      backHref="/admin"
      width="lg"
      actions={
        <Link href="/admin/usuarios/novo">
          <Button size="sm" icon={<UserPlus className="size-4" />} className="max-md:bg-white/15 max-md:shadow-none">
            <span className="max-md:sr-only">{t.admin.newUser}</span>
          </Button>
        </Link>
      }
    >
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t.users.search} aria-label={t.users.search} className="pl-10" type="search" />
        </div>
        <div className="flex gap-1.5 overflow-x-auto" role="radiogroup" aria-label={t.users.role}>
          {filters.map((f) => (
            <button
              key={f.value}
              role="radio"
              aria-checked={role === f.value}
              onClick={() => setRole(f.value)}
              className={cn(
                "h-9 shrink-0 rounded-full border px-3.5 text-sm font-semibold transition",
                role === f.value ? "border-brand-700 bg-brand-700 text-white" : "border-line bg-surface text-muted hover:text-fg",
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <Card className="overflow-hidden">
        {!users && !error && <ListSkeleton />}
        {error && <ErrorState onRetry={load} />}
        {users && list.length === 0 && <EmptyState title={t.users.empty} />}
        <ul className="divide-y divide-line">
          {list.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <Avatar name={u.full_name} seed={u.id} size={44} />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2">
                  <span className="truncate font-semibold">{u.full_name}</span>
                  <RoleBadge role={u.role} />
                </p>
                <p className="truncate text-sm text-muted">{u.email}</p>
                {u.role !== "admin" && (
                  <p className={cn("mt-0.5 inline-flex items-center gap-1 text-xs", u.terms_accepted_at ? "text-ok-strong dark:text-ok" : "text-amber-700 dark:text-amber-300")}>
                    {u.terms_accepted_at ? <CheckCircle2 className="size-3.5" aria-hidden /> : <Clock className="size-3.5" aria-hidden />}
                    {u.terms_accepted_at ? t.users.termsAccepted : t.users.termsPending}
                  </p>
                )}
              </div>
              <div className="flex w-full gap-2 sm:w-auto">
                {u.role === "guest" && (
                  <Link href="/admin/permissoes" className="flex-1 sm:flex-none">
                    <Button variant="outline" size="sm" block icon={<ShieldCheck className="size-4" />}>{t.users.permissions}</Button>
                  </Link>
                )}
                {u.role !== "admin" ? (
                  <Button variant="outline" size="sm" className="flex-1 sm:flex-none" icon={<KeyRound className="size-4" />} onClick={() => openChange(u)}>
                    {t.users.changePassword}
                  </Button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      </Card>
      <p className="mt-4 text-xs text-muted">{t.users.noEditNotice} {t.users.adminPasswordManual}</p>

      <Modal
        open={!!target}
        onClose={() => setTarget(null)}
        title={target ? t.users.changePasswordTitle(target.full_name) : ""}
        footer={
          <>
            <Button variant="ghost" onClick={() => setTarget(null)}>{t.common.cancel}</Button>
            <Button loading={saving} onClick={savePassword}>{t.common.save}</Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label={t.users.initialPassword} hint={t.users.passwordRule} error={pwError}>
            {(p) => (
              <div className="flex gap-2">
                <Input {...p} type="text" autoComplete="new-password" spellCheck={false} value={password} onChange={(e) => { setPassword(e.target.value); setPwError(null); }} className="font-mono" />
                <Button type="button" variant="outline" onClick={() => setPassword(generatePassword())} aria-label={t.users.generate} title={t.users.generate} className="shrink-0 px-3">
                  <Wand2 className="size-4" />
                </Button>
                <Button type="button" variant="outline" disabled={!password} onClick={() => navigator.clipboard?.writeText(password).then(() => toast.show({ tone: "success", title: t.users.copied }))} aria-label={t.users.copy} title={t.users.copy} className="shrink-0 px-3">
                  <Copy className="size-4" />
                </Button>
              </div>
            )}
          </Field>
          <Notice tone="warn">{t.users.passwordDelivery}</Notice>
        </div>
      </Modal>
    </Page>
  );
}
