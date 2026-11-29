"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, Hash, MessageCircle, ShieldCheck, UserRound, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { LogoMark } from "../brand/Logo";
import { useT } from "../providers/PreferencesProvider";
import { useSession } from "../providers/SessionProvider";
import { useChat } from "../providers/ChatProvider";
import { Avatar, UnreadBadge } from "../ui/Display";

function useNavItems() {
  const t = useT();
  const { profile } = useSession();
  const { unreadByType } = useChat();
  const items = [
    { href: "/conversas", label: t.nav.conversations, icon: MessageCircle, badge: unreadByType.direct },
    { href: "/grupos", label: t.nav.groups, icon: Users, badge: unreadByType.group },
    { href: "/canais", label: t.nav.channels, icon: Hash, badge: unreadByType.channel },
  ];
  const extra = [
    { href: "/notificacoes", label: t.nav.notifications, icon: Bell, badge: 0 },
    ...(profile?.role === "admin" ? [{ href: "/admin", label: t.nav.admin, icon: ShieldCheck, badge: 0 }] : []),
  ];
  return { items, extra, account: { href: "/conta", label: t.nav.account, icon: UserRound, badge: 0 } };
}

const isActive = (path: string, href: string) => path === href || path.startsWith(`${href}/`);

/** Barra inferior (mobile): Conversas, Grupos, Canais e Conta. */
export function BottomNav() {
  const path = usePathname();
  const { items, account } = useNavItems();
  const all = [...items, account];
  return (
    <nav aria-label="Principal" className="border-t border-line bg-surface pb-safe md:hidden">
      <ul className="grid grid-cols-4">
        {all.map(({ href, label, icon: Icon, badge }) => {
          const active = isActive(path, href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors",
                  active ? "text-brand-700 dark:text-brand-300" : "text-muted hover:text-fg",
                )}
              >
                <span className={cn("relative flex h-8 w-14 items-center justify-center rounded-full transition-colors", active && "bg-brand-100 dark:bg-brand-900/50")}>
                  <Icon className="size-[22px]" strokeWidth={active ? 2.4 : 2} aria-hidden />
                  {badge > 0 && <UnreadBadge count={badge} className="absolute -right-1 -top-1 ring-2 ring-surface" />}
                </span>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Menu lateral (desktop). */
export function NavRail() {
  const path = usePathname();
  const { profile } = useSession();
  const { items, extra, account } = useNavItems();
  const link = ({ href, label, icon: Icon, badge }: (typeof items)[number]) => {
    const active = isActive(path, href);
    return (
      <li key={href}>
        <Link
          href={href}
          aria-current={active ? "page" : undefined}
          title={label}
          className={cn(
            "group flex flex-col items-center gap-1 rounded-2xl px-1 py-2 text-[11px] font-medium transition-colors",
            active ? "text-white" : "text-white/80 hover:text-white",
          )}
        >
          <span className={cn("relative flex size-11 items-center justify-center rounded-2xl transition-colors", active ? "bg-white/20" : "group-hover:bg-white/10")}>
            <Icon className="size-[22px]" strokeWidth={active ? 2.4 : 2} aria-hidden />
            {badge > 0 && <UnreadBadge count={badge} className="absolute -right-1.5 -top-1 bg-white text-brand-800 ring-2 ring-brand-700" />}
          </span>
          <span className="max-w-full truncate text-[10.5px]">{label}</span>
        </Link>
      </li>
    );
  };
  return (
    <nav aria-label="Principal" className="hidden w-24 shrink-0 flex-col items-center bg-gradient-to-b from-brand-600 to-brand-700 py-4 md:flex dark:from-[#1b2430] dark:to-[#161d27]">
      <Link href="/conversas" className="mb-6 rounded-2xl ring-2 ring-white/30" aria-label="TeamTalk">
        <LogoMark size={44} />
      </Link>
      <ul className="flex w-full flex-col gap-1 px-2">{items.map(link)}</ul>
      <div className="my-3 h-px w-10 bg-white/25" />
      <ul className="flex w-full flex-col gap-1 px-2">{extra.map(link)}</ul>
      <div className="mt-auto">
        <Link href={account.href} title={account.label} aria-label={account.label} className="block rounded-full ring-2 ring-white/40 transition hover:ring-white">
          <Avatar name={profile?.full_name ?? null} seed={profile?.id} size={42} />
        </Link>
      </div>
    </nav>
  );
}
