"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, ChevronRight, Download, FileText, Globe, KeyRound, LogOut, Moon, RotateCcw, ShieldCheck, UserRound } from "lucide-react";
import type { GuestPermissionFlag } from "@/lib/data";
import { formatDateTime, cn } from "@/lib/utils";
import { config } from "@/lib/config";
import { LOCALES, type Locale } from "@/lib/i18n";
import { Page } from "@/components/shell/Page";
import { Avatar, Card, RoleBadge } from "@/components/ui/Display";
import { Button } from "@/components/ui/Button";
import { Switch } from "@/components/ui/Form";
import { useSession } from "@/components/providers/SessionProvider";
import { usePrefs, type ThemePref } from "@/components/providers/PreferencesProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { NOTIFY_KEY, useChat } from "@/components/providers/ChatProvider";

function Row({ icon, label, children, className }: { icon: React.ReactNode; label: string; children?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between", className)}>
      <span className="flex items-center gap-3 text-[15px] font-medium">
        <span className="text-muted">{icon}</span>
        {label}
      </span>
      {children}
    </div>
  );
}

function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-full bg-hover p-1">
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn("h-9 rounded-full px-3.5 text-sm font-semibold transition", value === o.value ? "bg-surface text-fg shadow-soft" : "text-muted hover:text-fg")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export default function AccountPage() {
  const { api, profile, guestPerms, signOut } = useSession();
  const { t, locale, setLocale, theme, setTheme } = usePrefs();
  const { conversations } = useChat();
  const toast = useToast();
  const router = useRouter();
  const [notify, setNotify] = useState(false);
  const [notifyState, setNotifyState] = useState<"ok" | "denied" | "unsupported">("ok");
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (typeof Notification === "undefined") {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setNotifyState("unsupported");
      return;
    }
    if (Notification.permission === "denied") setNotifyState("denied");
    try {
      setNotify(localStorage.getItem(NOTIFY_KEY) === "1" && Notification.permission === "granted");
    } catch { /* ignore */ }
  }, []);

  if (!profile) return null;

  const changeLocale = (l: Locale) => {
    setLocale(l);
    api.setLocale(l).catch(() => undefined);
  };

  const toggleNotify = async (v: boolean) => {
    if (!v) {
      localStorage.setItem(NOTIFY_KEY, "0");
      setNotify(false);
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === "granted") {
      localStorage.setItem(NOTIFY_KEY, "1");
      setNotify(true);
    } else {
      setNotifyState("denied");
    }
  };

  const logout = async () => {
    setLeaving(true);
    await signOut();
    router.replace("/login");
  };

  const flags: GuestPermissionFlag[] = ["can_start_direct", "can_send_attachments", "can_view_prior_history"];
  const myCollective = conversations.filter((c) => c.type !== "direct");

  return (
    <Page title={t.account.title} icon={<UserRound className="size-5" />}>
      <Card className="mb-5 flex items-center gap-4 p-5">
        <Avatar name={profile.full_name} seed={profile.id} size={64} />
        <div className="min-w-0">
          <p className="truncate text-lg font-bold">{profile.full_name}</p>
          <p className="truncate text-sm text-muted">{profile.email}</p>
          <RoleBadge role={profile.role} className="mt-1.5" />
        </div>
      </Card>

      {profile.role === "guest" && guestPerms && (
        <Card className="mb-5 p-4">
          <h2 className="mb-2 text-sm font-semibold text-muted">{t.account.guestPermissions}</h2>
          <ul className="space-y-1.5 text-sm">
            {flags.map((f) => (
              <li key={f} className="flex items-center justify-between">
                <span>{t.guestPerms[f]}</span>
                <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", guestPerms[f] ? "bg-green-100 text-ok-strong dark:bg-green-900/40 dark:text-green-200" : "bg-hover text-muted")}>
                  {guestPerms[f] ? "✓" : "—"}
                </span>
              </li>
            ))}
            <li className="pt-1 text-xs text-muted">
              {t.guestPerms.groupsChannels}: {myCollective.map((c) => c.name).join(", ") || "—"}
            </li>
          </ul>
        </Card>
      )}

      <Card className="mb-5 divide-y divide-line">
        <Row icon={<Globe className="size-5" />} label={t.account.language}>
          <Segmented<Locale> label={t.account.language} value={locale} onChange={changeLocale} options={LOCALES.map((l) => ({ value: l, label: l === "pt-BR" ? "Português" : "English" }))} />
        </Row>
        <Row icon={<Moon className="size-5" />} label={t.account.theme}>
          <Segmented<ThemePref>
            label={t.account.theme}
            value={theme}
            onChange={setTheme}
            options={[
              { value: "light", label: t.account.themeLight },
              { value: "dark", label: t.account.themeDark },
              { value: "system", label: t.account.themeSystem },
            ]}
          />
        </Row>
        <div className="px-4 py-2">
          <div className="flex items-start gap-3">
            <Bell className="mt-3 size-5 shrink-0 text-muted" aria-hidden />
            <div className="flex-1">
              <Switch
                checked={notify}
                onChange={toggleNotify}
                disabled={notifyState !== "ok"}
                label={t.account.notifications}
                description={
                  notifyState === "denied" ? t.account.notificationsDenied : notifyState === "unsupported" ? t.account.notificationsUnsupported : t.account.notificationsHelp
                }
              />
              <p className="pb-1 text-xs text-muted">{t.account.pushPlanned}</p>
            </div>
          </div>
        </div>
        <Row icon={<KeyRound className="size-5" />} label={t.account.password}>
          <span className="text-sm text-muted sm:max-w-[55%] sm:text-right">{t.account.passwordManaged}</span>
        </Row>
      </Card>

      {profile.role === "admin" && (
        <Link href="/admin" className="mb-5 flex items-center gap-3 rounded-2xl border border-line bg-surface p-4 shadow-soft transition hover:bg-hover md:hidden">
          <span className="inline-flex size-10 items-center justify-center rounded-xl bg-ink text-white"><ShieldCheck className="size-5" aria-hidden /></span>
          <span className="flex-1">
            <span className="block font-semibold">{t.admin.title}</span>
            <span className="block text-sm text-muted">{t.admin.subtitle}</span>
          </span>
          <ChevronRight className="size-5 text-muted" aria-hidden />
        </Link>
      )}

      <Link href="/instalar" className="mb-5 flex min-h-16 items-center gap-3 rounded-2xl border border-line bg-surface p-4 shadow-soft transition hover:bg-hover">
        <span className="inline-flex size-10 items-center justify-center rounded-xl bg-brand-100 text-brand-700"><Download className="size-5" aria-hidden /></span>
        <span className="flex-1">
          <span className="block font-semibold">{locale === "en" ? "Install TeamTalk" : "Instalar TeamTalk"}</span>
          <span className="block text-sm text-muted">{locale === "en" ? "Add TeamTalk to your home screen" : "Adicionar à tela inicial do celular ou computador"}</span>
        </span>
        <ChevronRight className="size-5 text-muted" aria-hidden />
      </Link>

      <Card className="mb-5 divide-y divide-line">
        <Link href="/termos" className="flex items-center justify-between px-4 py-3.5 transition hover:bg-hover">
          <span className="flex items-center gap-3 text-[15px] font-medium">
            <FileText className="size-5 text-muted" aria-hidden />
            <span>
              {t.account.terms}
              {profile.terms_accepted_at && <span className="block text-xs font-normal text-muted">{t.terms.acceptedOn(formatDateTime(profile.terms_accepted_at, locale))}</span>}
            </span>
          </span>
          <ChevronRight className="size-5 text-muted" aria-hidden />
        </Link>
        <div className="px-4 py-3.5">
          <p className="flex items-center gap-3 text-[15px] font-medium">
            <ShieldCheck className="size-5 text-muted" aria-hidden />
            {t.account.privacy}
          </p>
          <p className="mt-1.5 pl-8 text-sm text-muted">{t.account.privacyBody}</p>
        </div>
      </Card>

      <div className="flex flex-col gap-2">
        {config.demoMode && api.resetDemo && (
          <Button variant="outline" icon={<RotateCcw className="size-4" />} onClick={() => { api.resetDemo?.(); toast.show({ tone: "success", title: t.common.demoResetDone }); void logout(); }}>
            {t.account.resetDemo}
          </Button>
        )}
        <Button variant="outline" className="text-danger" icon={<LogOut className="size-4" />} loading={leaving} onClick={logout}>
          {leaving ? t.account.loggingOut : t.account.logout}
        </Button>
      </div>
      <p className="mt-6 text-center text-xs text-muted">TeamTalk · v0.1.0 (MVP)</p>
    </Page>
  );
}
