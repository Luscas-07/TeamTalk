"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";

/**
 * Abertura otimista de conversa: no toque do item da lista, o chat (cabeçalho
 * real + esqueleto) aparece no mesmo quadro, sem esperar o roteador do Next
 * buscar a rota no servidor — que pode demorar com função fria na Vercel ou
 * rede móvel lenta. Assim que a URL muda, o estado normal da rota assume
 * (sem repetir a animação de entrada).
 */
interface OpeningState {
  /** Conversa sendo aberta (antes da URL mudar). */
  pending: string | null;
  /** A rota atual veio de uma abertura otimista (não animar de novo). */
  continued: boolean;
  open: (id: string) => void;
  cancel: () => void;
}

const Ctx = createContext<OpeningState>({ pending: null, continued: false, open: () => undefined, cancel: () => undefined });

export function OpeningProvider({ children }: { children: React.ReactNode }) {
  const path = usePathname() ?? "";
  const [pending, setPending] = useState<string | null>(null);
  const [continued, setContinued] = useState(false);
  const [seen, setSeen] = useState(path);
  // Ajuste de estado durante o render quando a URL muda (padrão do React).
  if (seen !== path) {
    setSeen(path);
    setContinued(pending !== null && path.split("/")[2] === pending);
    setPending(null);
  }
  // Se a navegação não acontecer (erro de rede), não prende a tela no esqueleto.
  useEffect(() => {
    if (!pending) return;
    const t = setTimeout(() => setPending(null), 15_000);
    return () => clearTimeout(t);
  }, [pending]);

  const open = useCallback((id: string) => setPending(id), []);
  const cancel = useCallback(() => setPending(null), []);
  const value = useMemo(() => ({ pending, continued, open, cancel }), [pending, continued, open, cancel]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useOpening = () => useContext(Ctx);

/** Clique simples (sem teclas modificadoras/botão do meio) que o Next trata como navegação. */
export function isPlainClick(e: React.MouseEvent) {
  return e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && !e.defaultPrevented;
}
