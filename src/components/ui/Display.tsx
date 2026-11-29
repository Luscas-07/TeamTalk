"use client";
import { AlertTriangle, Inbox, Loader2, RefreshCw, Shield, User, Users, Megaphone } from "lucide-react";
import { avatarTone, cn, initials } from "@/lib/utils";
import type { ConversationType, Role } from "@/lib/data/types";
import { useT } from "../providers/PreferencesProvider";
import { Button } from "./Button";

export function Avatar({
  name, seed, size = 44, kind = "direct", className,
}: { name: string | null; seed?: string | null; size?: number; kind?: ConversationType; className?: string }) {
  const style = { width: size, height: size, fontSize: Math.round(size * 0.36) };
  if (kind === "group" || kind === "channel") {
    const Icon = kind === "group" ? Users : Megaphone;
    return (
      <span
        aria-hidden
        style={style}
        className={cn(
          "inline-flex shrink-0 items-center justify-center rounded-2xl",
          kind === "group" ? "bg-brand-100 text-brand-800 dark:bg-brand-900/50 dark:text-brand-200" : "bg-ink text-white dark:bg-gray-700",
          className,
        )}
      >
        <Icon style={{ width: size * 0.46, height: size * 0.46 }} />
      </span>
    );
  }
  return (
    <span
      aria-hidden
      style={style}
      className={cn("inline-flex shrink-0 items-center justify-center rounded-full font-semibold", avatarTone(seed ?? name), className)}
    >
      {name ? initials(name) : <User style={{ width: size * 0.5, height: size * 0.5 }} />}
    </span>
  );
}

export function RoleBadge({ role, className }: { role: Role; className?: string }) {
  const t = useT();
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide",
        role === "admin" && "bg-ink text-white dark:bg-gray-200 dark:text-gray-900",
        role === "collaborator" && "bg-brand-50 text-brand-800 dark:bg-brand-900/40 dark:text-brand-200",
        role === "guest" && "bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200",
        className,
      )}
    >
      {role === "admin" && <Shield className="size-3" aria-hidden />}
      {t.roles[role]}
    </span>
  );
}

export function UnreadBadge({ count, className }: { count: number; className?: string }) {
  if (!count) return null;
  return (
    <span
      className={cn(
        "inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-700 px-1.5 text-[11px] font-bold text-white",
        className,
      )}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}

export function Spinner({ className, label }: { className?: string; label?: string }) {
  return (
    <span role="status" className={cn("inline-flex items-center gap-2 text-muted", className)}>
      <Loader2 className="size-5 animate-spin text-brand-600" aria-hidden />
      {label && <span className="text-sm">{label}</span>}
    </span>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("animate-pulse rounded-lg bg-line/70", className)} />;
}

export function ListSkeleton({ rows = 6 }: { rows?: number }) {
  const t = useT();
  return (
    <div aria-busy="true" aria-label={t.common.loading} className="divide-y divide-line">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 px-4 py-3">
          <Skeleton className="size-12 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-2/5" />
            <Skeleton className="h-3 w-3/4" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function EmptyState({
  icon, title, body, action, className,
}: { icon?: React.ReactNode; title: string; body?: string; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center justify-center px-6 py-12 text-center animate-fade-in", className)}>
      <div className="mb-4 inline-flex size-16 items-center justify-center rounded-3xl bg-brand-50 text-brand-600 dark:bg-brand-900/30">
        {icon ?? <Inbox className="size-7" aria-hidden />}
      </div>
      <h2 className="text-base font-semibold">{title}</h2>
      {body && <p className="mt-1 max-w-xs text-sm text-muted">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry, className }: { message?: string; onRetry?: () => void; className?: string }) {
  const t = useT();
  return (
    <div role="alert" className={cn("flex flex-col items-center px-6 py-12 text-center", className)}>
      <div className="mb-4 inline-flex size-16 items-center justify-center rounded-3xl bg-red-50 text-danger dark:bg-red-900/30">
        <AlertTriangle className="size-7" aria-hidden />
      </div>
      <h2 className="text-base font-semibold">{t.common.errorTitle}</h2>
      <p className="mt-1 max-w-xs text-sm text-muted">{message ?? t.common.errorGeneric}</p>
      {onRetry && (
        <Button variant="outline" size="sm" className="mt-5" onClick={onRetry} icon={<RefreshCw className="size-4" />}>
          {t.common.retry}
        </Button>
      )}
    </div>
  );
}

export function Card({ className, children, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("rounded-2xl border border-line bg-surface shadow-soft", className)} {...rest}>
      {children}
    </div>
  );
}

export function Notice({ tone = "info", icon, children, className }: { tone?: "info" | "warn" | "danger"; icon?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "flex items-start gap-2.5 rounded-xl px-3.5 py-3 text-sm",
        tone === "info" && "bg-brand-50 text-brand-900 dark:bg-brand-900/30 dark:text-brand-100",
        tone === "warn" && "bg-amber-50 text-amber-900 dark:bg-amber-900/30 dark:text-amber-100",
        tone === "danger" && "bg-red-50 text-red-900 dark:bg-red-900/30 dark:text-red-100",
        className,
      )}
    >
      {icon && <span className="mt-0.5 shrink-0">{icon}</span>}
      <div className="min-w-0">{children}</div>
    </div>
  );
}
