"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import type { CollectiveInput, Profile } from "@/lib/data";
import { sectionBase } from "@/lib/utils";
import { useSession } from "../providers/SessionProvider";
import { usePrefs } from "../providers/PreferencesProvider";
import { useToast } from "../providers/ToastProvider";
import { useChat } from "../providers/ChatProvider";
import { SubpageHeader } from "../shell/SubpageHeader";
import { EmptyState, Skeleton } from "../ui/Display";
import { Button } from "../ui/Button";
import { CollectiveForm } from "./CollectiveForm";
import { MemberPicker } from "./MemberPicker";

/** Criação de grupo/canal direto na seção correspondente (somente Admin). */
export function CreateCollective({ kind }: { kind: "group" | "channel" }) {
  const { api, profile } = useSession();
  const { t } = usePrefs();
  const toast = useToast();
  const chat = useChat();
  const router = useRouter();
  const base = sectionBase(kind);
  const [people, setPeople] = useState<Profile[] | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const isAdmin = profile?.role === "admin";

  useEffect(() => {
    if (!isAdmin) return;
    api.listProfiles().then(setPeople).catch(() => setPeople([]));
  }, [api, isAdmin]);
  const candidates = useMemo(() => (people ?? []).filter((p) => p.id !== profile?.id), [people, profile?.id]);

  const title = kind === "group" ? t.manage.newGroupTitle : t.manage.newChannelTitle;

  if (!isAdmin) {
    return (
      <section className="flex h-full min-h-0 flex-col bg-surface">
        <SubpageHeader title={title} backHref={base} />
        <EmptyState icon={<ShieldAlert className="size-7" />} title={t.manage.notAdmin}
          action={<Link href={base}><Button variant="outline">{t.common.back}</Button></Link>} />
      </section>
    );
  }

  const create = async (input: CollectiveInput) => {
    setBusy(true);
    try {
      const id = await api.createCollective({
        type: kind,
        name: input.name,
        description: input.description,
        posting_policy: input.posting_policy,
        memberIds: [...selected],
      });
      await chat.reload();
      toast.show({ tone: "success", title: kind === "group" ? t.manage.groupCreated : t.manage.channelCreated, body: input.name });
      router.replace(`${base}/${id}`);
    } catch {
      toast.show({ tone: "error", title: t.common.errorGeneric });
      setBusy(false);
    }
  };

  return (
    <section className="flex h-full min-h-0 flex-col bg-surface">
      <SubpageHeader title={title} backHref={base} />
      <div className="tt-scroll min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-xl px-4 py-5 md:py-8">
          <CollectiveForm kind={kind} submitLabel={t.manageConv.create} busy={busy} onSubmit={(i) => void create(i)} onCancel={() => router.push(base)}>
            <div>
              <p className="mb-1 text-sm font-medium">
                {t.manageConv.membersLabel} <span className="font-normal text-muted">({selected.size})</span>
              </p>
              <p className="mb-2 text-xs text-muted">{t.manage.membersHint}</p>
              {people === null ? (
                <Skeleton className="h-40 w-full" />
              ) : (
                <>
                  <MemberPicker people={candidates} selected={selected} onChange={setSelected} emptyText={t.newChat.noPeopleTitle} />
                  {candidates.length === 0 && (
                    <Link href={`/admin/usuarios/novo?voltar=${encodeURIComponent(`${base}/novo`)}`} className="mt-2 inline-block text-sm font-semibold text-brand-700 hover:underline dark:text-brand-300">
                      + {t.list.registerCollaborator}
                    </Link>
                  )}
                </>
              )}
            </div>
          </CollectiveForm>
        </div>
      </div>
    </section>
  );
}
