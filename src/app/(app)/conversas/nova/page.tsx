"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Lock, Search } from "lucide-react";
import type { Profile } from "@/lib/data";
import { useSession } from "@/components/providers/SessionProvider";
import { usePrefs } from "@/components/providers/PreferencesProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { useChat } from "@/components/providers/ChatProvider";
import { Avatar, EmptyState, ErrorState, ListSkeleton, RoleBadge, Spinner } from "@/components/ui/Display";

export default function NewConversationPage() {
  const { api, profile, guestPerms } = useSession();
  const { t } = usePrefs();
  const toast = useToast();
  const chat = useChat();
  const router = useRouter();
  const [people, setPeople] = useState<Profile[] | null>(null);
  const [error, setError] = useState(false);
  const [query, setQuery] = useState("");
  const [starting, setStarting] = useState<string | null>(null);
  const blocked = profile?.role === "guest" && !guestPerms?.can_start_direct;

  const load = () => {
    setError(false);
    api.listProfiles().then(setPeople).catch(() => setError(true));
  };
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (people ?? [])
      .filter((p) => p.id !== profile?.id)
      .filter((p) => !q || p.full_name.toLowerCase().includes(q) || p.email.toLowerCase().includes(q));
  }, [people, query, profile?.id]);

  const start = async (p: Profile) => {
    setStarting(p.id);
    try {
      const id = await api.startDirect(p.id);
      await chat.reload();
      router.replace(`/conversas/${id}`);
    } catch {
      toast.show({ tone: "error", title: t.common.forbidden });
      setStarting(null);
    }
  };

  return (
    <section className="flex h-full min-h-0 flex-col bg-surface">
      <header className="flex h-14 shrink-0 items-center gap-1 bg-header px-1.5 text-white md:h-16 md:border-b md:border-line md:bg-surface md:px-4 md:text-fg">
        <Link href="/conversas" aria-label={t.common.back} className="inline-flex size-11 items-center justify-center rounded-full hover:bg-white/15 md:hover:bg-hover">
          <ArrowLeft className="size-6" />
        </Link>
        <h1 className="text-lg font-bold">{t.newChat.title}</h1>
      </header>
      {blocked ? (
        <EmptyState icon={<Lock className="size-7" />} title={t.newChat.title} body={t.newChat.guestBlocked} />
      ) : (
        <>
          <div className="border-b border-line p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
              <input
                autoFocus
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t.newChat.searchPeople}
                aria-label={t.newChat.searchPeople}
                className="h-11 w-full rounded-full bg-hover pl-9 pr-3 text-[15px] placeholder:text-muted focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand-600"
              />
            </div>
          </div>
          <div className="tt-scroll min-h-0 flex-1 overflow-y-auto">
            {!people && !error && <ListSkeleton />}
            {error && <ErrorState onRetry={load} />}
            {people && filtered.length === 0 && <EmptyState title={t.newChat.noPeople} />}
            <ul>
              {filtered.map((p) => (
                <li key={p.id}>
                  <button
                    onClick={() => start(p)}
                    disabled={!!starting}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-hover disabled:opacity-60"
                  >
                    <Avatar name={p.full_name} seed={p.id} size={46} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{p.full_name}</span>
                      <span className="block truncate text-sm text-muted">{p.email}</span>
                    </span>
                    {starting === p.id ? <Spinner /> : <RoleBadge role={p.role} />}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </section>
  );
}
