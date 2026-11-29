"use client";
import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { useSession } from "@/components/providers/SessionProvider";
import { useT } from "@/components/providers/PreferencesProvider";
import { EmptyState } from "@/components/ui/Display";
import { Button } from "@/components/ui/Button";

/** Proteção de interface. A autorização efetiva está no banco (RLS/RPC) e nas rotas do servidor. */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { profile } = useSession();
  const t = useT();
  if (profile?.role !== "admin") {
    return (
      <EmptyState
        className="flex-1"
        icon={<ShieldAlert className="size-7" />}
        title={t.errors.notAdmin}
        action={<Link href="/conversas"><Button variant="outline">{t.errors.goHome}</Button></Link>}
      />
    );
  }
  return <>{children}</>;
}
