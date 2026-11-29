"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight, Lock, Search, UserPlus, X } from "lucide-react";
import type { Profile } from "@/lib/data";
import { useSession } from "@/components/providers/SessionProvider";
import { usePrefs } from "@/components/providers/PreferencesProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { useChat } from "@/components/providers/ChatProvider";
import { SubpageHeader } from "@/components/shell/SubpageHeader";
import { Avatar, EmptyState, ErrorState, ListSkeleton, RoleBadge, Spinner } from "@/components/ui/Display";
import { Button } from "@/components/ui/Button";

/** Cadastro iniciado a partir daqui volta para cá e já oferece abrir a conversa. */
const REGISTER_HREF = "/admin/usuarios/novo?voltar=%2Fconversas%2Fnova&iniciar=1";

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
  const isAdmin = profile?.role === "admin";
  const blocked = profile?.role === "guest" && !guestPerms?.can_start_direct;

  const load = useCallback(() => {
    setError(false);
    setPeople(null);
    api.listProfiles().then(setPeople).catch(() => setError(true));
  }, [api]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!blocked) load();
  }, [load, blocked]);

  // Nunca listar o próprio usuário (não é possível conversar consigo mesmo).
  const others = useMemo(() => (people ?? []).filter((p) => p.id !== profile?.id), [people, profile?.id]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return others.filter((p) => !q || p.full_name.toLowerCase().includes(q) || p.email.toLowerCase().includes(q));
  }, [others, query]);

  const start = async (p: Profile) => {
    if (p.id === profile?.id) return;
    setStarting(p.id);
    try {
      const id = await api.startDirect(p.id);
      await chat.reload();
      router.replace(`/conversas/${id}`);
    } catch {
      toast.show({ tone: "error", title: t.newChat.startFailed });
      setStarting(null);
    }
  };

  return (
    <section className="flex h-full min-h-0 flex-col bg-surface">
      <SubpageHeader
        title={t.newChat.title}
        subtitle={people && others.length > 0 ? t.newChat.people(others.length) : undefined}
        backHref="/conversas"
      />

      {blocked ? (
        <EmptyState icon={<Lock className="size-7" />} title={t.newChat.title} body={t.newChat.guestBlocked} />
      ) : (
        <>
          {others.length > 0 && (
            <div className="border-b border-line px-3 py-3 md:px-4">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t.newChat.searchPeople}
                  aria-label={t.newChat.searchPeople}
                  className="h-11 w-full rounded-full border border-transparent bg-hover pl-10 pr-10 text-[15px] text-fg placeholder:text-muted focus:border-brand-600 focus:bg-surface focus:outline-none"
                />
                {query && (
                  <button onClick={() => setQuery("")} aria-label={t.newChat.clearSearch} className="absolute right-1.5 top-1/2 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-muted hover:bg-line">
                    <X className="size-4" />
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="tt-scroll min-h-0 flex-1 overflow-y-auto">
            {!people && !error && <ListSkeleton />}
            {error && <ErrorState message={t.newChat.loadError} onRetry={load} />}

            {/* Ninguém cadastrado/disponível além do próprio usuário */}
            {people && others.length === 0 && (
              <EmptyState
                icon={<UserPlus className="size-7" />}
                title={t.newChat.noPeopleTitle}
                body={isAdmin ? t.newChat.noPeopleAdminBody : t.newChat.noPeopleBody}
                action={
                  isAdmin ? (
                    <Link href={REGISTER_HREF}>
                      <Button size="lg" icon={<UserPlus className="size-5" />}>{t.list.registerCollaborator}</Button>
                    </Link>
                  ) : undefined
                }
              />
            )}

            {/* Há pessoas, mas a busca não encontrou ninguém */}
            {people && others.length > 0 && filtered.length === 0 && (
              <EmptyState
                icon={<Search className="size-7" />}
                title={t.newChat.noResults(query.trim())}
                body={t.newChat.noResultsBody}
                action={<Button variant="outline" size="sm" onClick={() => setQuery("")}>{t.newChat.clearSearch}</Button>}
              />
            )}

            {people && filtered.length > 0 && (
              <ul className="pb-6">
                {isAdmin && !query && (
                  <li>
                    <Link href={REGISTER_HREF} className="flex min-h-16 items-center gap-3 px-4 py-2.5 transition-colors hover:bg-hover">
                      <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-brand-700 text-white">
                        <UserPlus className="size-5" aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1 font-semibold text-brand-800 dark:text-brand-200">{t.newChat.registerShortcut}</span>
                      <ChevronRight className="size-5 text-muted" aria-hidden />
                    </Link>
                  </li>
                )}
                {filtered.map((p) => (
                  <li key={p.id}>
                    <button
                      onClick={() => void start(p)}
                      disabled={!!starting}
                      className="flex min-h-16 w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-hover disabled:opacity-60"
                    >
                      <Avatar name={p.full_name} seed={p.id} size={48} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{p.full_name}</span>
                        <span className="block truncate text-sm text-muted">{p.email}</span>
                      </span>
                      {starting === p.id ? <Spinner label={t.newChat.starting} /> : <RoleBadge role={p.role} className="max-[359px]:hidden" />}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </section>
  );
}
