import type { GuestPermissions, Message, Profile } from "./types";
import type { TeamTalkApi } from "./api";

/**
 * Cache em memória da página mais recente de cada conversa.
 *
 * - Começa a buscar o histórico já no toque do item da lista (antes da
 *   navegação terminar) e reaproveita a mesma requisição ao abrir o chat.
 * - Ao reabrir uma conversa, mostra a última página conhecida na hora e
 *   revalida em seguida com o servidor (a resposta do servidor sempre vence).
 * - Mantido atualizado pelos eventos do Realtime (novas mensagens e
 *   exclusões); descartado na ressincronização após queda de conexão, na
 *   troca de usuário e no logout. Fica só na memória da aba: nada é gravado
 *   no aparelho, e todo dado vem das mesmas consultas sujeitas à RLS.
 */

export const FIRST_PAGE = 30;
const FRESH_MS = 4_000; // reaproveita a busca iniciada no toque
const KEEP_MS = 5 * 60_000; // validade da página guardada

type Entry = { rows: Message[]; at: number };

const cache = new Map<string, Entry>();
const starts = new Map<string, Promise<string | null>>();
const inflight = new Map<string, { at: number; promise: Promise<Message[]> }>();
let owner: string | null = null;
let generation = 0; // Invalida resultados de requisições antigas após perda de acesso.

/** Garante que o cache pertence ao usuário atual (descarta ao trocar). */
export function setHistoryOwner(userId: string | null) {
  if (owner === userId) return;
  owner = userId;
  clearHistory();
}

export function getHistoryGeneration() {
  return generation;
}

export function clearHistory() {
  generation += 1;
  cache.clear();
  inflight.clear();
  starts.clear();
}

/**
 * Convidado sem acesso ao histórico anterior (RN-005) só enxerga mensagens a
 * partir da própria entrada. Sem esse limite na consulta, o banco percorre
 * todo o histórico invisível da conversa (a RLS descarta linha a linha) antes
 * de devolver a página — em grupos grandes, segundos. A RLS continua sendo a
 * regra; o limite só evita trabalho inútil.
 */
export function needsHistoryBound(profile: Profile | null, perms: GuestPermissions | null) {
  return profile?.role === "guest" && !perms?.can_view_prior_history;
}

/** Limite inferior da consulta de histórico (ou undefined, sem limite). */
export async function historyBound(api: TeamTalkApi, conversationId: string, bounded: boolean) {
  if (!bounded) return undefined;
  let p = starts.get(conversationId);
  if (!p) {
    p = api.getMembershipStart(conversationId);
    starts.set(conversationId, p);
    p.catch(() => starts.delete(conversationId));
  }
  return (await p) ?? undefined;
}

/** Última página conhecida da conversa, se ainda válida. */
export function cachedHistory(conversationId: string): Message[] | null {
  const e = cache.get(conversationId);
  if (!e || Date.now() - e.at > KEEP_MS) return null;
  return e.rows;
}

/**
 * Busca a página mais recente. Reaproveita uma busca iniciada há pouco
 * (por exemplo, no toque do item da lista) em vez de repetir a consulta.
 */
export function loadHistory(
  api: TeamTalkApi,
  conversationId: string,
  opts?: { fresh?: boolean; bounded?: boolean },
): Promise<Message[]> {
  const running = inflight.get(conversationId);
  if (running && (!opts?.fresh || Date.now() - running.at < FRESH_MS)) return running.promise;
  const done = cache.get(conversationId);
  if (opts?.fresh && done && Date.now() - done.at < FRESH_MS) return Promise.resolve(done.rows);
  const forOwner = owner;
  const forGeneration = generation;
  const promise = historyBound(api, conversationId, !!opts?.bounded)
    .then((after) => api.listMessages(conversationId, { limit: FIRST_PAGE, after }))
    .then((rows) => {
      if (owner === forOwner && generation === forGeneration) cache.set(conversationId, { rows, at: Date.now() });
      return rows;
    })
    .finally(() => {
      if (inflight.get(conversationId)?.promise === promise) inflight.delete(conversationId);
    });
  inflight.set(conversationId, { at: Date.now(), promise });
  return promise;
}

/** Inicia a busca em segundo plano (toque/hover no item da lista). */
export function prefetchHistory(api: TeamTalkApi, conversationId: string, bounded: boolean) {
  if (inflight.has(conversationId)) return;
  const e = cache.get(conversationId);
  if (e && Date.now() - e.at < FRESH_MS) return;
  loadHistory(api, conversationId, { bounded }).catch(() => undefined);
}

/** Aplica um evento do Realtime à página guardada. */
export function patchHistory(m: Message, kind: "insert" | "update") {
  const e = cache.get(m.conversation_id);
  if (!e) return;
  const i = e.rows.findIndex((r) => r.id === m.id);
  if (i >= 0) {
    const rows = [...e.rows];
    rows[i] = m;
    cache.set(m.conversation_id, { ...e, rows });
  } else if (kind === "insert") {
    const rows = [...e.rows, m].sort((a, b) => a.created_at.localeCompare(b.created_at)).slice(-FIRST_PAGE);
    cache.set(m.conversation_id, { ...e, rows });
  }
}

/** Atualiza a página guardada com o estado que o chat aberto já tem. */
export function rememberHistory(conversationId: string, rows: Message[], expectedGeneration: number) {
  // Uma limpeza por troca de conta ou revogação nunca pode ser desfeita no unmount.
  if (expectedGeneration !== generation || owner === null) return;
  cache.set(conversationId, { rows: rows.slice(-FIRST_PAGE), at: Date.now() });
}
