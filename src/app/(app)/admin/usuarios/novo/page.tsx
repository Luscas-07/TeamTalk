"use client";
import Link from "next/link";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, Copy, MessageCirclePlus, UserPlus, Wand2 } from "lucide-react";
import { ApiError, MIN_PASSWORD_LENGTH, type GuestPermissionFlag, type Profile, type Role } from "@/lib/data";
import { cn, EMAIL_RE, generatePassword, safeReturnTo } from "@/lib/utils";
import { Page } from "@/components/shell/Page";
import { Card, Notice } from "@/components/ui/Display";
import { Button } from "@/components/ui/Button";
import { Checkbox, Field, Input } from "@/components/ui/Form";
import { useSession } from "@/components/providers/SessionProvider";
import { usePrefs } from "@/components/providers/PreferencesProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { useChat } from "@/components/providers/ChatProvider";

type Errors = Partial<Record<"name" | "email" | "password", string>>;
const FLAGS: GuestPermissionFlag[] = ["can_start_direct", "can_send_attachments", "can_view_prior_history"];

export default function NewUserPage() {
  return (
    <Suspense>
      <NewUserForm />
    </Suspense>
  );
}

function NewUserForm() {
  const { api } = useSession();
  const chat = useChat();
  const router = useRouter();
  const params = useSearchParams();
  // Contexto de origem: ao vir de "Nova conversa", o fluxo continua até o chat.
  const returnTo = safeReturnTo(params.get("voltar"), "/admin/usuarios");
  const offerChat = params.get("iniciar") === "1";
  const [createdProfile, setCreatedProfile] = useState<Profile | null>(null);
  const [startingChat, setStartingChat] = useState(false);
  const { t } = usePrefs();
  const toast = useToast();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("collaborator");
  const [password, setPassword] = useState("");
  const [guest, setGuest] = useState<Record<GuestPermissionFlag, boolean>>({
    can_start_direct: false,
    can_send_attachments: false,
    can_view_prior_history: false,
  });
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [created, setCreated] = useState<string | null>(null);

  const validate = (): Errors => {
    const e: Errors = {};
    if (name.trim().length < 2 || name.trim().length > 120) e.name = t.users.errors.name;
    if (!EMAIL_RE.test(email.trim())) e.email = t.users.errors.email;
    if (password.length < MIN_PASSWORD_LENGTH) e.password = t.users.errors.password;
    return e;
  };

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setFormError(null);
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    try {
      const p = await api.createUser({
        full_name: name.trim(),
        email: email.trim().toLowerCase(),
        role,
        password,
        guest: role === "guest" ? guest : undefined,
      });
      setCreated(p.full_name);
      setCreatedProfile(p);
      setPassword("");
      void chat.reload();
    } catch (err) {
      setFormError(err instanceof ApiError && err.code === "duplicate" ? t.users.errors.duplicate : err instanceof ApiError && err.code === "forbidden" ? t.common.forbidden : t.common.errorGeneric);
    } finally {
      setSaving(false);
    }
  };

  const startChat = async () => {
    if (!createdProfile) return;
    setStartingChat(true);
    try {
      const id = await api.startDirect(createdProfile.id);
      await chat.reload();
      router.replace(`/conversas/${id}`);
    } catch {
      toast.show({ tone: "error", title: t.newChat.startFailed });
      setStartingChat(false);
    }
  };

  const reset = () => {
    setCreated(null);
    setCreatedProfile(null);
    setName("");
    setEmail("");
    setRole("collaborator");
    setErrors({});
  };

  const roles: Role[] = ["collaborator", "guest", "admin"];

  return (
    <Page title={t.users.newTitle} subtitle={t.users.subtitle} icon={<UserPlus className="size-5" />} backHref={returnTo}>
      {created ? (
        <Card className="flex flex-col items-center p-8 text-center animate-pop">
          <CheckCircle2 className="mb-3 size-12 text-ok" aria-hidden />
          <p className="text-lg font-bold">{t.users.created(created)}</p>
          <Notice tone="warn" className="mt-4 text-left">{t.users.passwordDelivery}</Notice>
          <p className="mt-3 text-sm text-muted">{t.users.firstAccessInfo}</p>
          <div className="mt-6 flex w-full flex-col gap-2 sm:w-auto">
            {offerChat && createdProfile && (
              <Button size="lg" loading={startingChat} onClick={() => void startChat()} icon={<MessageCirclePlus className="size-5" />}>
                {t.users.startChatWith(createdProfile.full_name.split(" ")[0])}
              </Button>
            )}
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button variant="outline" onClick={reset} icon={<UserPlus className="size-4" />}>{t.users.createAnother}</Button>
              <Link href={returnTo} className="sm:flex-1">
                <Button variant="outline" block icon={<ArrowLeft className="size-4" />}>
                  {returnTo === "/conversas/nova" ? t.users.backToNewChat : t.users.backToList}
                </Button>
              </Link>
            </div>
          </div>
        </Card>
      ) : (
        <form onSubmit={submit} noValidate>
          <Card className="space-y-5 p-5 md:p-6">
            <Field label={t.users.fullName} error={errors.name}>
              {(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" maxLength={120} />}
            </Field>
            <Field label={t.users.email} error={errors.email}>
              {(p) => <Input {...p} type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />}
            </Field>

            <fieldset>
              <legend className="mb-1.5 text-sm font-medium">{t.users.role}</legend>
              <div className="grid grid-cols-3 gap-2">
                {roles.map((r) => (
                  <label
                    key={r}
                    className={cn(
                      "flex h-11 cursor-pointer items-center justify-center rounded-xl border text-sm font-semibold transition",
                      role === r ? "border-brand-700 bg-brand-50 text-brand-800 dark:bg-brand-900/40 dark:text-brand-100" : "border-line text-muted hover:text-fg",
                    )}
                  >
                    <input type="radio" name="role" value={r} checked={role === r} onChange={() => setRole(r)} className="sr-only" />
                    {t.roles[r]}
                  </label>
                ))}
              </div>
            </fieldset>

            {role === "guest" && (
              <fieldset className="rounded-xl border border-line px-4 py-2 animate-fade-in">
                <legend className="px-1 text-sm font-medium">{t.users.guestPermissions}</legend>
                {FLAGS.map((f) => (
                  <Checkbox key={f} checked={guest[f]} onChange={(v) => setGuest((g) => ({ ...g, [f]: v }))} label={t.guestPerms[f]} />
                ))}
                <p className="pb-2 text-xs text-muted">{t.guestPerms.groupsChannels}: {t.manageConv.subtitle}</p>
              </fieldset>
            )}

            <Field label={t.users.initialPassword} hint={t.users.passwordRule} error={errors.password}>
              {(p) => (
                <div className="flex gap-2">
                  <Input {...p} type="text" spellCheck={false} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className="font-mono" />
                  <Button type="button" variant="outline" onClick={() => setPassword(generatePassword())} title={t.users.generate} aria-label={t.users.generate} className="shrink-0 px-3">
                    <Wand2 className="size-4" />
                  </Button>
                  <Button type="button" variant="outline" disabled={!password} title={t.users.copy} aria-label={t.users.copy} className="shrink-0 px-3"
                    onClick={() => navigator.clipboard?.writeText(password).then(() => toast.show({ tone: "success", title: t.users.copied }))}>
                    <Copy className="size-4" />
                  </Button>
                </div>
              )}
            </Field>
            <Notice tone="warn">{t.users.passwordDelivery}</Notice>
            {formError && <Notice tone="danger">{formError}</Notice>}
            <div className="flex justify-end">
              <Button type="submit" size="lg" loading={saving} icon={<UserPlus className="size-4" />}>
                {saving ? t.users.creating : t.users.create}
              </Button>
            </div>
          </Card>
        </form>
      )}
    </Page>
  );
}
