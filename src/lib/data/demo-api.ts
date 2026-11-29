"use client";
/**
 * MODO DEMONSTRAÇÃO — dados fictícios em memória (persistidos apenas no
 * navegador). Reproduz as mesmas regras de acesso do banco para que as telas
 * possam ser apresentadas sem Supabase. NÃO é a implementação real.
 */
import type { TeamTalkApi } from "./api";
import {
  ApiError, type AdminAction, type AuditAccessEntry, type AuditFilters, type AuditRecord, type CollectiveConversation,
  type ConversationSummary, type ConversationType, type CreateUserInput, type GuestPermissions, type Member,
  type Message, type NotificationItem, type PostingPolicy, type Profile, type RealtimeHandlers, type SendMessageInput,
  type CollectiveInput,
} from "./types";
import type { Locale } from "../i18n";

interface Conv {
  id: string; type: ConversationType; name: string | null; description: string | null; created_at: string; created_by: string;
  archived_at?: string | null; archived_by?: string | null; posting_policy?: PostingPolicy;
}
interface Membership { conversation_id: string; user_id: string; joined_at: string; last_read_at: string }
interface AuditEvent {
  id: number; seq: number; event: "created" | "deleted"; message: Message; conversation_type: ConversationType;
  conversation_name: string | null; sender_name: string; sender_email: string; occurred_at: string; prev_hash: string | null; hash: string;
}
interface Store {
  version: number;
  profiles: Profile[];
  guestPerms: GuestPermissions[];
  conversations: Conv[];
  members: Membership[];
  messages: Message[];
  audit: AuditEvent[];
  accessLog: AuditAccessEntry[];
  adminActions: AdminAction[];
}

const STORE_KEY = "tt-demo-store";
const SESSION_KEY = "tt-demo-session";
const STORE_VERSION = 4;

const uuid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
      });

const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const wait = (ms = 160) => new Promise((r) => setTimeout(r, ms));

function fnvHash(s: string) {
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < s.length; i++) {
    h1 ^= s.charCodeAt(i); h1 = Math.imul(h1, 16777619);
    h2 ^= s.charCodeAt(i); h2 = Math.imul(h2, 2246822519);
  }
  return ((h1 >>> 0).toString(16).padStart(8, "0") + (h2 >>> 0).toString(16).padStart(8, "0")).repeat(4);
}

export const DEMO_ACCOUNTS = [
  { id: "d0000000-0000-4000-8000-000000000001", email: "helena.duarte@teamtalk.demo", full_name: "Helena Duarte", role: "admin" },
  { id: "d0000000-0000-4000-8000-000000000002", email: "marcos.lima@teamtalk.demo", full_name: "Marcos Lima", role: "collaborator" },
  { id: "d0000000-0000-4000-8000-000000000003", email: "juliana.prado@teamtalk.demo", full_name: "Juliana Prado", role: "collaborator" },
  { id: "d0000000-0000-4000-8000-000000000004", email: "ricardo.nunes@teamtalk.demo", full_name: "Ricardo Nunes", role: "collaborator" },
  { id: "d0000000-0000-4000-8000-000000000005", email: "camila.rocha@teamtalk.demo", full_name: "Camila Rocha", role: "collaborator" },
  { id: "d0000000-0000-4000-8000-000000000006", email: "patricia.vidal@consultoria.demo", full_name: "Patrícia Vidal", role: "guest" },
] as const;

function seed(): Store {
  const [ADM, MAR, JUL, RIC, CAM, PAT] = DEMO_ACCOUNTS.map((a) => a.id);
  const profiles: Profile[] = DEMO_ACCOUNTS.map((a, i) => ({
    id: a.id, email: a.email, full_name: a.full_name, role: a.role, locale: "pt-BR",
    terms_version: a.role === "admin" || a.role === "guest" ? null : "1.0",
    terms_accepted_at: a.role === "admin" || a.role === "guest" ? null : ago(60 * 24 * (10 - i)),
    created_at: ago(60 * 24 * 30),
  }));
  const conv = (id: string, type: ConversationType, name: string | null, description: string | null): Conv =>
    ({ id, type, name, description, created_at: ago(60 * 24 * 20), created_by: ADM });
  const conversations: Conv[] = [
    conv("c0000000-0000-4000-8000-000000000001", "group", "Diretoria", "Alinhamentos da diretoria e C-level"),
    conv("c0000000-0000-4000-8000-000000000002", "group", "Planejamento Estratégico", "Metas, OKRs e ciclo de planejamento"),
    conv("c0000000-0000-4000-8000-000000000003", "group", "Inteligência de Mercado", "Concorrência, tendências e dados de mercado"),
    conv("c0000000-0000-4000-8000-000000000004", "channel", "Projetos Estratégicos", "Status dos projetos prioritários"),
    { ...conv("c0000000-0000-4000-8000-000000000005", "channel", "Comunicados Corporativos", "Avisos oficiais do setor"), posting_policy: "admins" },
    conv("c0000000-0000-4000-8000-000000000006", "direct", null, null),
    conv("c0000000-0000-4000-8000-000000000007", "direct", null, null),
    conv("c0000000-0000-4000-8000-000000000008", "direct", null, null),
  ];
  const [DIR, PLA, INT, PRO, COM, D1, D2, D3] = conversations.map((c) => c.id);
  const m = (conversation_id: string, user_id: string, joinedMin = 60 * 24 * 20, readMin = 0): Membership =>
    ({ conversation_id, user_id, joined_at: ago(joinedMin), last_read_at: ago(readMin) });
  const members: Membership[] = [
    ...[ADM, MAR, JUL].map((u) => m(DIR, u)),
    ...[ADM, MAR, JUL, CAM].map((u) => m(PLA, u, undefined, u === MAR ? 300 : 0)),
    m(PLA, PAT, 60 * 24 * 2),
    ...[ADM, RIC, CAM, JUL].map((u) => m(INT, u)),
    ...[ADM, MAR, JUL, RIC, CAM].map((u) => m(PRO, u, undefined, u === MAR ? 1000 : 0)),
    ...[ADM, MAR, JUL, RIC, CAM, PAT].map((u) => m(COM, u, u === PAT ? 60 * 24 * 2 : undefined)),
    m(D1, MAR), m(D1, JUL, undefined, 0), m(D2, MAR, undefined, 120), m(D2, RIC),
    m(D3, MAR), m(D3, PAT, 60 * 24 * 2),
  ];
  const msg = (conversation_id: string, sender_id: string, min: number, body: string, att?: Partial<Message>): Message => ({
    id: uuid(), conversation_id, sender_id, body, created_at: ago(min), deleted_at: null,
    attachment_path: null, attachment_name: null, attachment_size: null, attachment_mime: null, ...att,
  });
  const messages: Message[] = [
    msg(COM, ADM, 60 * 24 * 5, "Bem-vindos ao TeamTalk! Este canal concentra os comunicados oficiais do setor estratégico."),
    msg(COM, ADM, 60 * 24, "Lembrete: o fechamento do planejamento trimestral será na sexta-feira, às 16h."),
    msg(PLA, JUL, 60 * 26, "Pessoal, subi a versão preliminar dos OKRs do próximo trimestre."),
    msg(PLA, JUL, 60 * 26 - 1, "", { body: null, attachment_path: `${PLA}/okrs.pdf`, attachment_name: "OKRs-preliminares.pdf", attachment_size: 482_113, attachment_mime: "application/pdf" }),
    msg(PLA, MAR, 60 * 5, "Revisei os indicadores de crescimento. Sugiro priorizar categorias de alto giro."),
    msg(PLA, CAM, 60 * 4, "Concordo. Posso preparar o comparativo regional até amanhã?"),
    msg(PLA, PAT, 60 * 3, "Do lado da consultoria, temos benchmarks que podem ajudar nessa priorização."),
    msg(PRO, RIC, 60 * 20, "Projeto Expansão Logística: fase de diagnóstico concluída ✅"),
    msg(PRO, CAM, 60 * 18, "Projeto Seller Insights: aguardando aprovação do orçamento."),
    msg(INT, RIC, 60 * 30, "Novo relatório de tendências de e-commerce no Sudeste disponível."),
    msg(DIR, ADM, 60 * 48, "Reunião de diretoria confirmada para terça, 10h."),
    msg(DIR, MAR, 60 * 47, "Confirmado. Levo a pauta de investimentos."),
    msg(D1, JUL, 45, "Marcos, conseguiu ver os números de conversão que enviei?"),
    msg(D1, MAR, 40, "Vi sim! Ficaram ótimos. Vou usar na apresentação de amanhã."),
    msg(D1, JUL, 12, "Perfeito. Se precisar de mais algum recorte, me avise."),
    msg(D2, RIC, 90, "Pode me passar o contato do time de Planejamento para o estudo de mercado?"),
    msg(D3, PAT, 60 * 20, "Olá Marcos! Envio amanhã o material da consultoria."),
  ];
  const store: Store = {
    version: STORE_VERSION, profiles,
    guestPerms: [{ user_id: PAT, can_start_direct: false, can_send_attachments: true, can_view_prior_history: false }],
    conversations, members, messages: [], audit: [], accessLog: [],
    adminActions: profiles.filter((p) => p.role !== "admin").map((p, i) => ({
      id: i + 1, actor_id: ADM, actor_name: "Helena Duarte", action: "user_created", target_user_id: p.id,
      target_name: p.full_name, target_id: null, details: { role: p.role }, occurred_at: ago(60 * 24 * 30 - i),
    })),
  };
  messages.sort((a, b) => a.created_at.localeCompare(b.created_at)).forEach((mm) => {
    store.messages.push(mm);
    appendAudit(store, "created", mm);
  });
  return store;
}

function appendAudit(store: Store, event: "created" | "deleted", message: Message) {
  const last = store.audit[store.audit.length - 1];
  const conv = store.conversations.find((c) => c.id === message.conversation_id)!;
  const sender = store.profiles.find((p) => p.id === message.sender_id)!;
  const seq = (last?.seq ?? 0) + 1;
  const occurred_at = new Date().toISOString();
  const hash = fnvHash([last?.hash ?? "GENESIS", seq, event, message.id, message.body ?? "", message.attachment_path ?? "", occurred_at].join("|"));
  store.audit.push({
    id: seq, seq, event, message: { ...message }, conversation_type: conv.type, conversation_name: conv.name,
    sender_name: sender.full_name, sender_email: sender.email, occurred_at, prev_hash: last?.hash ?? null, hash,
  });
}

export class DemoApi implements TeamTalkApi {
  readonly mode = "demo" as const;
  private store: Store;
  private listeners = new Set<RealtimeHandlers>();
  private blobUrls = new Map<string, string>();

  constructor() {
    this.store = this.load();
  }

  private load(): Store {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Store;
        if (parsed.version === STORE_VERSION) return parsed;
      }
    } catch { /* armazenamento indisponível */ }
    const s = seed();
    this.persist(s);
    return s;
  }

  private persist(s: Store = this.store) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(s)); } catch { /* ignore */ }
  }

  resetDemo() {
    this.store = seed();
    this.persist();
    this.listeners.forEach((l) => l.onMembershipChange());
  }

  private me(): string | null {
    try { return sessionStorage.getItem(SESSION_KEY); } catch { return null; }
  }
  private requireMe(): Profile {
    const id = this.me();
    const p = this.store.profiles.find((x) => x.id === id);
    if (!p) throw new ApiError("no session", "unauthorized");
    return p;
  }
  private requireAdmin(): Profile {
    const p = this.requireMe();
    if (p.role !== "admin") throw new ApiError("forbidden", "forbidden");
    return p;
  }
  private perms(userId: string) {
    return this.store.guestPerms.find((g) => g.user_id === userId) ?? null;
  }
  private membership(convId: string, userId: string) {
    return this.store.members.find((m) => m.conversation_id === convId && m.user_id === userId) ?? null;
  }
  private canSee(msg: Message, userId: string) {
    const mem = this.membership(msg.conversation_id, userId);
    if (!mem) return false;
    const me = this.store.profiles.find((p) => p.id === userId)!;
    if (me.role !== "guest") return true;
    return this.perms(userId)?.can_view_prior_history || msg.created_at >= mem.joined_at;
  }
  private termsOk(p: Profile) {
    return p.role === "admin" || !!p.terms_accepted_at;
  }
  private canPost(convId: string, p: Profile) {
    const c = this.store.conversations.find((x) => x.id === convId);
    return (
      !!c && this.termsOk(p) && !!this.membership(convId, p.id) && !c.archived_at &&
      ((c.posting_policy ?? "all") === "all" || p.role === "admin")
    );
  }
  private notifyConversationChange() {
    this.listeners.forEach((l) => (l.onConversationChange ?? l.onMembershipChange)());
  }
  private logAccess(action: string, filters: Record<string, unknown>, count: number) {
    const me = this.requireAdmin();
    this.store.accessLog.unshift({
      id: this.store.accessLog.length + 1, admin_id: me.id, admin_email: me.email, action, filters,
      result_count: count, accessed_at: new Date().toISOString(),
    });
    this.persist();
  }
  private logAdmin(action: string, target_user_id: string | null, target_id: string | null, details: Record<string, unknown>) {
    const me = this.requireMe();
    this.store.adminActions.unshift({
      id: this.store.adminActions.length + 1, actor_id: me.id, actor_name: me.full_name, action, target_user_id,
      target_name: this.store.profiles.find((p) => p.id === target_user_id)?.full_name ?? null, target_id, details,
      occurred_at: new Date().toISOString(),
    });
  }
  private emit(msg: Message, kind: "insert" | "update") {
    for (const l of this.listeners) {
      const me = this.me();
      if (me && this.canSee(msg, me)) l.onMessage({ ...msg }, kind);
    }
  }

  // ---------------------------------------------------------------- Sessão
  async signIn(email: string) {
    await wait(300);
    const p = this.store.profiles.find((x) => x.email.toLowerCase() === email.trim().toLowerCase());
    if (!p || p.is_active === false) throw new ApiError("invalid", "unauthorized");
    sessionStorage.setItem(SESSION_KEY, p.id);
  }
  async signOut() {
    sessionStorage.removeItem(SESSION_KEY);
  }
  async currentUserId() {
    return this.me();
  }
  async completeFirstLogin(_password: string) {
    throw new ApiError("Not available in demo mode", "forbidden");
  }

  async getMyProfile() {
    const id = this.me();
    return this.store.profiles.find((p) => p.id === id) ?? null;
  }
  async getMyGuestPermissions() {
    const id = this.me();
    return id ? this.perms(id) : null;
  }
  async acceptTerms(version: string) {
    const me = this.requireMe();
    me.terms_version = version;
    me.terms_accepted_at = new Date().toISOString();
    this.persist();
  }
  async setLocale(locale: Locale) {
    this.requireMe().locale = locale;
    this.persist();
  }

  // ------------------------------------------------------------ Conversas
  async listProfiles() {
    const me = this.requireMe();
    const visible = this.store.profiles.filter((p) => {
      if (me.role === "admin") return true;
      if (p.is_active === false) return false;
      if (me.role !== "guest" || p.id === me.id || this.perms(me.id)?.can_start_direct) return true;
      return this.store.members.some((a) => a.user_id === me.id && this.membership(a.conversation_id, p.id));
    });
    return [...visible].sort((a, b) => a.full_name.localeCompare(b.full_name));
  }

  async listConversations(): Promise<ConversationSummary[]> {
    await wait();
    const me = this.requireMe();
    return this.store.members
      .filter((m) => m.user_id === me.id)
      .map((mem) => {
        const c = this.store.conversations.find((x) => x.id === mem.conversation_id)!;
        const visible = this.store.messages.filter((x) => x.conversation_id === c.id && this.canSee(x, me.id));
        const last = visible[visible.length - 1];
        const otherMem = c.type === "direct" ? this.store.members.find((x) => x.conversation_id === c.id && x.user_id !== me.id) : null;
        const other = otherMem ? this.store.profiles.find((p) => p.id === otherMem.user_id) : null;
        return {
          id: c.id, type: c.type, name: c.name, description: c.description,
          other_user_id: other?.id ?? null, other_user_name: other?.full_name ?? null, other_user_role: other?.role ?? null,
          member_count: this.store.members.filter((x) => x.conversation_id === c.id).length,
          last_message_body: last?.body ?? null, last_message_sender_id: last?.sender_id ?? null,
          last_message_deleted: last ? !!last.deleted_at : null, last_message_has_attachment: last ? !!last.attachment_path : null,
          last_message_at: last?.created_at ?? null,
          unread_count: visible.filter((x) => x.created_at > mem.last_read_at && x.sender_id !== me.id && !x.deleted_at).length,
          created_at: c.created_at,
          archived_at: c.archived_at ?? null,
          posting_policy: c.posting_policy ?? "all",
        };
      })
      .sort((a, b) => (b.last_message_at ?? b.created_at).localeCompare(a.last_message_at ?? a.created_at));
  }

  async listMembers(conversationId: string): Promise<Member[]> {
    const me = this.requireMe();
    const conv = this.store.conversations.find((c) => c.id === conversationId);
    if (!this.membership(conversationId, me.id) && !(me.role === "admin" && conv?.type !== "direct")) return [];
    return this.store.members
      .filter((m) => m.conversation_id === conversationId)
      .map((m) => {
        const p = this.store.profiles.find((x) => x.id === m.user_id)!;
        return { user_id: p.id, full_name: p.full_name, email: p.email, role: p.role, joined_at: m.joined_at };
      })
      .sort((a, b) => a.full_name.localeCompare(b.full_name));
  }

  async startDirect(otherUserId: string) {
    await wait();
    const me = this.requireMe();
    if (!this.termsOk(me)) throw new ApiError("terms", "forbidden");
    const existing = this.store.conversations.find(
      (c) => c.type === "direct" && this.membership(c.id, me.id) && this.membership(c.id, otherUserId),
    );
    if (existing) return existing.id;
    if (me.role === "guest" && !this.perms(me.id)?.can_start_direct) throw new ApiError("guest", "forbidden");
    const id = uuid();
    const now = new Date().toISOString();
    this.store.conversations.push({ id, type: "direct", name: null, description: null, created_at: now, created_by: me.id });
    this.store.members.push(
      { conversation_id: id, user_id: me.id, joined_at: now, last_read_at: now },
      { conversation_id: id, user_id: otherUserId, joined_at: now, last_read_at: now },
    );
    this.persist();
    return id;
  }

  async listMessages(conversationId: string, opts?: { before?: string; after?: string; limit?: number }) {
    await wait(220);
    const me = this.requireMe();
    if (!this.membership(conversationId, me.id)) return [];
    const all = this.store.messages.filter(
      (m) =>
        m.conversation_id === conversationId &&
        this.canSee(m, me.id) &&
        (!opts?.before || m.created_at < opts.before) &&
        (!opts?.after || m.created_at >= opts.after),
    );
    return all.slice(-(opts?.limit ?? 50)).map((m) => ({ ...m }));
  }

  async getMembershipStart(conversationId: string) {
    await wait(120);
    const me = this.requireMe();
    return this.membership(conversationId, me.id)?.joined_at ?? null;
  }

  async sendMessage({ id, conversationId, body, file }: SendMessageInput) {
    await wait(350);
    if (typeof navigator !== "undefined" && !navigator.onLine) throw new ApiError("offline", "network");
    const me = this.requireMe();
    if (!this.canPost(conversationId, me)) throw new ApiError("forbidden", "forbidden");
    if (file && me.role === "guest" && !this.perms(me.id)?.can_send_attachments) throw new ApiError("forbidden", "forbidden");
    const dup = this.store.messages.find((m) => m.id === id);
    if (dup) return { ...dup };
    const message: Message = {
      id, conversation_id: conversationId, sender_id: me.id, body: body?.trim() || null,
      attachment_path: file ? `${conversationId}/${id}-${file.name}` : null,
      attachment_name: file?.name ?? null, attachment_size: file?.size ?? null, attachment_mime: file?.type || null,
      created_at: new Date().toISOString(), deleted_at: null,
    };
    if (file && message.attachment_path) this.blobUrls.set(message.attachment_path, URL.createObjectURL(file));
    this.store.messages.push(message);
    appendAudit(this.store, "created", message);
    this.persist();
    this.emit(message, "insert");
    this.scheduleDemoReply(conversationId, me.id);
    return { ...message };
  }

  /** Resposta automática (claramente fictícia) para demonstrar o tempo real. */
  private scheduleDemoReply(conversationId: string, senderId: string) {
    const conv = this.store.conversations.find((c) => c.id === conversationId);
    if (conv?.type !== "direct") return;
    const other = this.store.members.find((m) => m.conversation_id === conversationId && m.user_id !== senderId);
    if (!other) return;
    setTimeout(() => {
      const reply: Message = {
        id: uuid(), conversation_id: conversationId, sender_id: other.user_id,
        body: "Recebido! (resposta automática do modo demonstração)", attachment_path: null, attachment_name: null,
        attachment_size: null, attachment_mime: null, created_at: new Date().toISOString(), deleted_at: null,
      };
      this.store.messages.push(reply);
      appendAudit(this.store, "created", reply);
      this.persist();
      this.emit(reply, "insert");
    }, 2500);
  }

  async deleteMessage(messageId: string) {
    await wait();
    const me = this.requireMe();
    const m = this.store.messages.find((x) => x.id === messageId);
    if (!m || m.sender_id !== me.id || m.deleted_at) throw new ApiError("forbidden", "forbidden");
    appendAudit(this.store, "deleted", m);
    Object.assign(m, { deleted_at: new Date().toISOString(), body: null, attachment_path: null, attachment_name: null, attachment_size: null, attachment_mime: null });
    this.persist();
    this.emit(m, "update");
  }

  async markRead(conversationId: string) {
    const me = this.requireMe();
    const mem = this.membership(conversationId, me.id);
    if (mem) {
      mem.last_read_at = new Date().toISOString();
      this.persist();
    }
  }

  async getAttachmentUrl(path: string) {
    const blob = this.blobUrls.get(path);
    if (blob) return blob;
    const text = `Arquivo de demonstração (${path.split("/").pop()}).\nNo ambiente real o arquivo é servido pelo Supabase Storage com link temporário.`;
    return `data:text/plain;charset=utf-8,${encodeURIComponent(text)}`;
  }

  async listNotifications(limit = 50): Promise<NotificationItem[]> {
    await wait();
    const me = this.requireMe();
    const since = new Date(Date.now() - 14 * 24 * 3600_000).toISOString();
    return this.store.messages
      .filter((m) => m.sender_id !== me.id && !m.deleted_at && m.created_at > since && this.canSee(m, me.id))
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, limit)
      .map((m) => {
        const c = this.store.conversations.find((x) => x.id === m.conversation_id)!;
        const s = this.store.profiles.find((p) => p.id === m.sender_id)!;
        return {
          message_id: m.id, conversation_id: c.id, conversation_type: c.type, conversation_name: c.name,
          sender_id: s.id, sender_name: s.full_name, body: m.body, has_attachment: !!m.attachment_path,
          created_at: m.created_at, is_unread: m.created_at > (this.membership(c.id, me.id)?.last_read_at ?? ""),
        };
      });
  }

  subscribe(handlers: RealtimeHandlers) {
    this.listeners.add(handlers);
    setTimeout(() => handlers.onStatus("online"), 200);
    const on = () => handlers.onStatus("online");
    const off = () => handlers.onStatus("offline");
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      this.listeners.delete(handlers);
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }

  // ---------------------------------------------------------------- Admin
  async createUser(input: CreateUserInput) {
    await wait(400);
    const admin = this.requireAdmin();
    const email = input.email.trim().toLowerCase();
    if (this.store.profiles.some((p) => p.email === email)) throw new ApiError("duplicate", "duplicate");
    const profile: Profile = {
      id: uuid(), email, full_name: input.full_name.trim(), role: input.role, locale: "pt-BR",
      terms_version: null, terms_accepted_at: null, is_active: true, created_at: new Date().toISOString(),
    };
    this.store.profiles.push(profile);
    if (input.role === "guest") {
      this.store.guestPerms.push({
        user_id: profile.id,
        can_start_direct: !!input.guest?.can_start_direct,
        can_send_attachments: !!input.guest?.can_send_attachments,
        can_view_prior_history: !!input.guest?.can_view_prior_history,
      });
    }
    this.logAdmin("user_created", profile.id, null, { role: input.role, email, by: admin.email });
    this.persist();
    return profile;
  }

  async changePassword(userId: string) {
    await wait(300);
    this.requireAdmin();
    const target = this.store.profiles.find((p) => p.id === userId);
    if (!target || target.role === "admin") throw new ApiError("forbidden", "forbidden");
    this.logAdmin("password_changed", userId, null, {});
    this.persist();
  }

  async setUserActive(userId: string, active: boolean): Promise<Profile> {
    const admin = this.requireAdmin();
    const target = this.store.profiles.find((p) => p.id === userId);
    if (!target || target.role === "admin" || target.id === admin.id)
      throw new ApiError("forbidden", "forbidden");
    target.is_active = active;
    this.logAdmin(active ? "user_reactivated" : "user_deactivated", userId, null, {});
    this.persist();
    return target;
  }

  async deleteTestUser(userId: string, email: string): Promise<void> {
    this.requireAdmin();
    const target = this.store.profiles.find((p) => p.id === userId);
    if (!target || target.role === "admin" || target.is_active !== false ||
        target.email.toLowerCase() !== email.trim().toLowerCase() ||
        !!target.terms_accepted_at ||
        this.store.messages.some((m) => m.sender_id === userId) ||
        this.store.members.some((m) => m.user_id === userId) ||
        this.store.conversations.some((c) => c.created_by === userId) ||
        this.store.adminActions.some((a) => a.actor_id === userId &&
          a.action !== "first_password_changed")) {
      throw new ApiError("conta com histórico ou vínculos", "forbidden");
    }
    this.logAdmin("test_user_deleted", userId, null, { email: target.email });
    this.store.profiles = this.store.profiles.filter((p) => p.id !== userId);
    this.store.guestPerms = this.store.guestPerms.filter((p) => p.user_id !== userId);
    this.persist();
  }

  async listGuestPermissions() {
    this.requireAdmin();
    return this.store.guestPerms.map((g) => ({ ...g }));
  }

  async setGuestPermissions(p: GuestPermissions) {
    await wait();
    this.requireAdmin();
    const i = this.store.guestPerms.findIndex((g) => g.user_id === p.user_id);
    if (i >= 0) this.store.guestPerms[i] = { ...p };
    else this.store.guestPerms.push({ ...p });
    this.logAdmin("guest_permissions_changed", p.user_id, null, { ...p });
    this.persist();
  }

  async listCollective(): Promise<CollectiveConversation[]> {
    await wait();
    this.requireAdmin();
    return this.store.conversations
      .filter((c) => c.type !== "direct")
      .map((c) => this.toCollective(c))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  private toCollective(c: Conv): CollectiveConversation {
    return {
      id: c.id, type: c.type as "group" | "channel", name: c.name!, description: c.description, created_at: c.created_at,
      created_by: c.created_by, archived_at: c.archived_at ?? null, posting_policy: c.posting_policy ?? "all",
      member_ids: this.store.members.filter((m) => m.conversation_id === c.id).map((m) => m.user_id),
    };
  }

  private requireCollective(id: string) {
    const c = this.store.conversations.find((x) => x.id === id);
    if (!c || c.type === "direct") throw new ApiError("not found", "not_found");
    return c;
  }

  async getCollective(conversationId: string) {
    await wait();
    const me = this.requireMe();
    const c = this.store.conversations.find((x) => x.id === conversationId && x.type !== "direct");
    if (!c || (me.role !== "admin" && !this.membership(c.id, me.id))) return null;
    return this.toCollective(c);
  }

  async updateCollective(conversationId: string, input: CollectiveInput) {
    await wait(250);
    this.requireAdmin();
    const c = this.requireCollective(conversationId);
    if (c.archived_at) throw new ApiError("archived", "validation");
    const name = input.name.trim();
    if (name.length < 2 || name.length > 80) throw new ApiError("name", "validation");
    const policy = input.posting_policy ?? c.posting_policy ?? "all";
    if (c.type !== "channel" && policy !== "all") throw new ApiError("policy", "validation");
    const before = { name: c.name, description: c.description, posting_policy: c.posting_policy ?? "all" };
    Object.assign(c, { name, description: input.description?.trim() || null, posting_policy: policy });
    this.logAdmin("conversation_updated", null, conversationId, { before, after: { name, description: c.description, posting_policy: policy } });
    this.persist();
    this.notifyConversationChange();
  }

  async setArchived(conversationId: string, archived: boolean) {
    await wait(250);
    const admin = this.requireAdmin();
    const c = this.requireCollective(conversationId);
    if (archived === !!c.archived_at) return;
    c.archived_at = archived ? new Date().toISOString() : null;
    c.archived_by = archived ? admin.id : null;
    this.logAdmin(archived ? "conversation_archived" : "conversation_unarchived", null, conversationId, { name: c.name });
    this.persist();
    this.notifyConversationChange();
  }

  async createCollective(input: { type: "group" | "channel"; name: string; description: string | null; memberIds: string[]; posting_policy?: PostingPolicy }) {
    await wait(300);
    const admin = this.requireAdmin();
    const id = uuid();
    const now = new Date().toISOString();
    this.store.conversations.push({
      id, type: input.type, name: input.name.trim(), description: input.description, created_at: now, created_by: admin.id,
      posting_policy: input.type === "channel" ? input.posting_policy ?? "all" : "all",
    });
    for (const u of new Set([admin.id, ...input.memberIds])) {
      this.store.members.push({ conversation_id: id, user_id: u, joined_at: now, last_read_at: now });
    }
    this.logAdmin("conversation_created", null, id, { type: input.type, name: input.name });
    this.persist();
    this.listeners.forEach((l) => l.onMembershipChange());
    return id;
  }

  async setMembers(conversationId: string, add: string[], remove: string[]) {
    await wait();
    this.requireAdmin();
    if (this.requireCollective(conversationId).archived_at) throw new ApiError("archived", "validation");
    const now = new Date().toISOString();
    for (const u of add) {
      if (!this.membership(conversationId, u)) this.store.members.push({ conversation_id: conversationId, user_id: u, joined_at: now, last_read_at: now });
    }
    this.store.members = this.store.members.filter((m) => !(m.conversation_id === conversationId && remove.includes(m.user_id)));
    this.logAdmin("members_changed", null, conversationId, { added: add, removed: remove });
    this.persist();
    this.listeners.forEach((l) => l.onMembershipChange());
  }

  async adminStats() {
    await wait();
    this.requireAdmin();
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return {
      users: this.store.profiles.length,
      guests: this.store.profiles.filter((p) => p.role === "guest").length,
      conversations: this.store.conversations.length,
      messages_today: this.store.messages.filter((m) => m.created_at >= today.toISOString()).length,
    };
  }

  async adminRecentActions(limit = 20) {
    this.requireAdmin();
    return this.store.adminActions.slice(0, limit).map((a) => ({
      ...a,
      // Mantém o id bruto (filtro por conversa) e expõe o nome para exibição.
      target_name: a.target_name ?? (a.target_id ? this.store.conversations.find((c) => c.id === a.target_id)?.name ?? null : null),
    }));
  }

  // ------------------------------------------------------------ Auditoria
  async auditSearch(f: AuditFilters): Promise<AuditRecord[]> {
    await wait(300);
    this.requireAdmin();
    const q = f.query?.trim().toLowerCase();
    const rows = this.store.audit
      .filter((e) => e.event === "created")
      .filter((e) => !f.conversationId || e.message.conversation_id === f.conversationId)
      .filter((e) => !f.senderId || e.message.sender_id === f.senderId)
      .filter((e) => !f.from || e.message.created_at >= f.from)
      .filter((e) => !f.to || e.message.created_at < f.to)
      .filter((e) => !q || (e.message.body ?? "").toLowerCase().includes(q) || (e.message.attachment_name ?? "").toLowerCase().includes(q))
      .map((e): AuditRecord => {
        const del = this.store.audit.find((d) => d.event === "deleted" && d.message.id === e.message.id);
        return {
          event_id: e.id, message_id: e.message.id, conversation_id: e.message.conversation_id,
          conversation_type: e.conversation_type,
          conversation_name: e.conversation_name ?? this.directName(e.message.conversation_id),
          sender_id: e.message.sender_id, sender_name: e.sender_name, sender_email: e.sender_email, body: e.message.body,
          attachment_name: e.message.attachment_name, attachment_size: e.message.attachment_size,
          attachment_mime: e.message.attachment_mime, has_attachment: !!e.message.attachment_path,
          message_created_at: e.message.created_at, deleted_at: del?.occurred_at ?? null, hash: e.hash,
        };
      })
      .filter((r) => !f.onlyDeleted || r.deleted_at)
      .sort((a, b) => b.message_created_at.localeCompare(a.message_created_at));
    const page = rows.slice(f.offset ?? 0, (f.offset ?? 0) + (f.limit ?? 100));
    this.logAccess("search", Object.fromEntries(Object.entries(f).filter(([, v]) => v !== null && v !== "" && v !== undefined)), page.length);
    return page;
  }

  async auditDeletedMessage(messageId: string): Promise<AuditRecord | null> {
    this.requireAdmin();
    const created = this.store.audit.find((event) => event.message.id === messageId && event.event === "created");
    const deleted = this.store.audit.find((event) => event.message.id === messageId && event.event === "deleted");
    const result: AuditRecord | null = created && deleted ? {
      event_id: created.id,
      message_id: messageId,
      conversation_id: created.message.conversation_id,
      conversation_type: created.conversation_type,
      conversation_name: created.conversation_name ?? this.directName(created.message.conversation_id),
      sender_id: created.message.sender_id,
      sender_name: created.sender_name,
      sender_email: created.sender_email,
      body: created.message.body,
      attachment_name: created.message.attachment_name,
      attachment_size: created.message.attachment_size,
      attachment_mime: created.message.attachment_mime,
      has_attachment: !!created.message.attachment_path,
      message_created_at: created.message.created_at,
      deleted_at: deleted.occurred_at,
      hash: created.hash,
    } : null;
    this.logAccess("view_deleted_message", { message_id: messageId }, result ? 1 : 0);
    return result;
  }

  private directName(convId: string) {
    return this.store.members
      .filter((m) => m.conversation_id === convId)
      .map((m) => this.store.profiles.find((p) => p.id === m.user_id)?.full_name ?? "?")
      .sort()
      .join(" · ");
  }

  async auditConversations() {
    this.requireAdmin();
    const list = this.store.conversations.map((c) => ({ id: c.id, type: c.type, name: c.name ?? this.directName(c.id) }));
    this.logAccess("list_conversations", {}, list.length);
    return list;
  }

  async auditAccessLog(limit = 100) {
    await wait();
    this.requireAdmin();
    const rows = this.store.accessLog.slice(0, limit).map((r) => ({ ...r }));
    this.logAccess("view_access_log", {}, rows.length);
    return rows;
  }

  async auditAttachmentUrl(eventId: number) {
    this.requireAdmin();
    const ev = this.store.audit.find((e) => e.id === eventId);
    this.logAccess("view_attachment", { event_id: eventId }, ev?.message.attachment_path ? 1 : 0);
    if (!ev?.message.attachment_path) throw new ApiError("not found", "not_found");
    return this.getAttachmentUrl(ev.message.attachment_path);
  }

  async auditVerify() {
    await wait(500);
    this.requireAdmin();
    let prev: string | null = null;
    let checked = 0;
    for (const e of this.store.audit) {
      checked++;
      const expect = fnvHash([prev ?? "GENESIS", e.seq, e.event, e.message.id, e.message.body ?? "", e.message.attachment_path ?? "", e.occurred_at].join("|"));
      if (e.prev_hash !== prev || e.hash !== expect || e.seq !== checked) {
        this.logAccess("verify_integrity", {}, 0);
        return { ok: false, checked, first_invalid_seq: e.seq };
      }
      prev = e.hash;
    }
    this.logAccess("verify_integrity", {}, checked);
    return { ok: true, checked, first_invalid_seq: null };
  }
}
