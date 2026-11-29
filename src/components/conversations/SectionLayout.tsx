"use client";
import { usePathname } from "next/navigation";
import { MessagesSquare } from "lucide-react";
import type { ConversationType } from "@/lib/data";
import { cn } from "@/lib/utils";
import { ConversationListPane } from "./ConversationList";
import { useT } from "../providers/PreferencesProvider";
import { LogoMark } from "../brand/Logo";
import { ChatLoading } from "../chat/ChatShell";
import { useOpening } from "../shell/Opening";

const BASE: Record<ConversationType, string> = { direct: "/conversas", group: "/grupos", channel: "/canais" };

/**
 * Layout das seções de conversa. Desktop: lista + área principal lado a lado.
 * Mobile: lista em tela cheia; ao abrir uma conversa, o chat ocupa a tela
 * deslizando da direita (220 ms) e, ao voltar, a lista retorna da esquerda
 * (180 ms). A lista nunca desmonta, então a rolagem dela é preservada.
 * Com "reduzir movimento" ativo, a troca é imediata.
 */
export function SectionLayout({ kind, children }: { kind: ConversationType; children: React.ReactNode }) {
  const path = usePathname();
  const { pending, continued, cancel } = useOpening();
  const routed = path !== BASE[kind];
  // Abertura otimista: o chat aparece no toque, antes de a rota chegar.
  const opening = !routed && !!pending;
  const detail = routed || opening;
  return (
    <div className="relative flex min-h-0 flex-1">
      <div
        className={cn(
          "relative min-h-0 w-full border-line md:flex md:w-[360px] md:shrink-0 md:flex-col md:border-r lg:w-[400px]",
          "max-md:animate-back-in motion-reduce:animate-none",
          detail ? "hidden" : "flex flex-col",
        )}
      >
        <ConversationListPane kind={kind} />
      </div>
      <div
        className={cn(
          "min-h-0 min-w-0 flex-1 flex-col bg-bg",
          // Já animou na abertura otimista: a troca para a rota é invisível.
          !(routed && continued) && "max-md:animate-push-in motion-reduce:animate-none",
          detail ? "flex" : "hidden md:flex",
        )}
      >
        {opening ? <ChatLoading kind={kind} id={pending!} onBack={cancel} /> : children}
      </div>
    </div>
  );
}

export function EmptyMain() {
  const t = useT();
  return (
    <div className="tt-chat-pattern hidden h-full flex-col items-center justify-center gap-4 p-8 text-center md:flex">
      <div className="relative">
        <LogoMark size={88} />
        <MessagesSquare className="absolute -bottom-2 -right-3 size-9 rounded-xl bg-surface p-1.5 text-brand-600 shadow-soft" aria-hidden />
      </div>
      <div>
        <h2 className="text-xl font-bold">{t.list.selectConversation}</h2>
        <p className="mt-1 max-w-sm text-sm text-muted">{t.list.selectConversationBody}</p>
      </div>
      <p className="mt-6 text-xs text-muted">{t.login.auditNotice}</p>
    </div>
  );
}
