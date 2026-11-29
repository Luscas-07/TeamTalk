"use client";
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import { getBrowserSupabase } from "../supabase/client";
import { MIN_PASSWORD_LENGTH, type TeamTalkApi } from "./api";
import {
  ApiError, type AdminAction, type AdminStats, type AuditAccessEntry, type AuditFilters, type AuditRecord,
  type CollectiveConversation, type CollectiveInput, type ConversationSummary, type PostingPolicy, type CreateUserInput, type GuestPermissions,
  type Member, type Message, type NotificationItem, type Profile, type RealtimeHandlers, type SendMessageInput,
} from "./types";
import type { Locale } from "../i18n";

function toApiError(e: PostgrestError | { message: string; code?: string } | null | undefined): ApiError {
  if (!e) return new ApiError("unknown");
  const code = (e as PostgrestError).code;
  if (code === "42501" || code === "PGRST301") return new ApiError(e.message, "forbidden");
  if (code === "23505") return new ApiError(e.message, "duplicate");
  if (code === "PGRST116") return new ApiError(e.message, "not_found");
  if (/fetch|network|Failed to fetch|NetworkError/i.test(e.message)) return new ApiError(e.message, "network");
  return new ApiError(e.message, "unknown");
}

function unwrap<T>(res: { data: T | null; error: PostgrestError | null }): T {
  if (res.error) throw toApiError(res.error);
  return res.data as T;
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      credentials: "same-origin",
    });
  } catch (e) {
    throw new ApiError(String(e), "network");
  }
  const json = (await res.json().catch(() => ({}))) as { error?: string; code?: ApiError["code"] } & T;
  if (!res.ok) throw new ApiError(json.error ?? res.statusText, json.code ?? (res.status === 403 ? "forbidden" : "unknown"));
  return json;
}

const COLLECTIVE_COLUMNS =
  "id, type, name, description, created_at, created_by, archived_at, posting_policy, conversation_members(user_id)";
type CollectiveRow = Omit<CollectiveConversation, "member_ids"> & { conversation_members: { user_id: string }[] };
const toCollective = ({ conversation_members, ...c }: CollectiveRow): CollectiveConversation => ({
  ...c,
  posting_policy: c.posting_policy ?? "all",
  member_ids: conversation_members.map((m) => m.user_id),
});

const safeFileName = (name: string) =>
  name.normalize("NFKD").replace(/[^\w.\-]+/g, "_").replace(/_+/g, "_").slice(-120) || "arquivo";

export class SupabaseApi implements TeamTalkApi {
  readonly mode = "supabase" as const;
  private sb: SupabaseClient = getBrowserSupabase();

  async signIn(email: string, password: string) {
    const { error } = await this.sb.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (error) {
      if (/invalid/i.test(error.message)) throw new ApiError(error.message, "unauthorized");
      throw toApiError(error);
    }
  }

  async completeFirstLogin(password: string) {
    if (password.length < MIN_PASSWORD_LENGTH) throw new ApiError(`A senha deve ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres`, "validation");
    const { error: grantError } = await this.sb.rpc("grant_initial_password_change");
    if (grantError) throw toApiError(grantError);
    const { error } = await this.sb.auth.updateUser({ password });
    if (error) throw toApiError(error);
  }

  async signOut() {
    await this.sb.auth.signOut();
  }

  async currentUserId() {
    const { data } = await this.sb.auth.getSession();
    return data.session?.user.id ?? null;
  }

  async getMyProfile() {
    const id = await this.currentUserId();
    if (!id) return null;
    return unwrap(await this.sb.from("profiles").select("*").eq("id", id).maybeSingle()) as Profile | null;
  }

  async getMyGuestPermissions() {
    const id = await this.currentUserId();
    if (!id) return null;
    return unwrap(await this.sb.from("guest_permissions").select("*").eq("user_id", id).maybeSingle()) as GuestPermissions | null;
  }

  async acceptTerms(version: string) {
    unwrap(await this.sb.rpc("accept_terms", { p_version: version, p_user_agent: navigator.userAgent }));
  }

  async setLocale(locale: Locale) {
    unwrap(await this.sb.rpc("set_my_locale", { p_locale: locale }));
  }

  async listProfiles() {
    const me = await this.getMyProfile();
    const query = this.sb.from("profiles").select("*").order("full_name");
    return unwrap(await (me?.role === "admin" ? query : query.eq("is_active", true))) as Profile[];
  }

  async listConversations() {
    return (unwrap(await this.sb.rpc("list_my_conversations")) ?? []) as ConversationSummary[];
  }

  async listMembers(conversationId: string) {
    const rows = unwrap(
      await this.sb
        .from("conversation_members")
        .select("user_id, joined_at, profile:profiles!conversation_members_user_id_fkey(full_name, email, role)")
        .eq("conversation_id", conversationId),
    ) as unknown as { user_id: string; joined_at: string; profile: { full_name: string; email: string; role: Member["role"] } | null }[];
    return rows
      .map((r) => ({
        user_id: r.user_id,
        joined_at: r.joined_at,
        full_name: r.profile?.full_name ?? "—",
        email: r.profile?.email ?? "",
        role: r.profile?.role ?? "collaborator",
      }))
      .sort((a, b) => a.full_name.localeCompare(b.full_name));
  }

  async startDirect(otherUserId: string) {
    return unwrap(await this.sb.rpc("start_direct_conversation", { p_other: otherUserId })) as string;
  }

  async listMessages(conversationId: string, opts?: { before?: string; after?: string; limit?: number }) {
    let q = this.sb
      .from("messages")
      .select("*")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: false })
      .limit(opts?.limit ?? 50);
    if (opts?.before) q = q.lt("created_at", opts.before);
    if (opts?.after) q = q.gte("created_at", opts.after);
    const rows = unwrap(await q) as Message[];
    return rows.reverse();
  }

  async getMembershipStart(conversationId: string) {
    const userId = await this.currentUserId();
    if (!userId) throw new ApiError("no session", "unauthorized");
    const row = unwrap(
      await this.sb
        .from("conversation_members")
        .select("joined_at")
        .eq("conversation_id", conversationId)
        .eq("user_id", userId)
        .maybeSingle(),
    ) as { joined_at: string } | null;
    return row?.joined_at ?? null;
  }

  async sendMessage({ id, conversationId, body, file }: SendMessageInput) {
    const userId = await this.currentUserId();
    if (!userId) throw new ApiError("no session", "unauthorized");
    let attachment: Pick<Message, "attachment_path" | "attachment_name" | "attachment_size" | "attachment_mime"> = {
      attachment_path: null, attachment_name: null, attachment_size: null, attachment_mime: null,
    };
    if (file) {
      // Caminho determinístico pelo id: o reenvio não duplica o arquivo.
      const path = `${conversationId}/${id}-${safeFileName(file.name)}`;
      const up = await this.sb.storage.from("attachments").upload(path, file, {
        upsert: false,
        contentType: file.type || "application/octet-stream",
      });
      if (up.error && !/exists|duplicate/i.test(up.error.message)) {
        throw toApiError({ message: up.error.message, code: /row-level|policy|unauthorized/i.test(up.error.message) ? "42501" : undefined });
      }
      attachment = {
        attachment_path: path,
        attachment_name: file.name.slice(0, 255),
        attachment_size: file.size,
        attachment_mime: file.type || null,
      };
    }
    const res = await this.sb
      .from("messages")
      .insert({ id, conversation_id: conversationId, sender_id: userId, body: body?.trim() || null, ...attachment })
      .select("*")
      .single();
    if (res.error?.code === "23505") {
      // Já gravada numa tentativa anterior (reenvio idempotente).
      return unwrap(await this.sb.from("messages").select("*").eq("id", id).single()) as Message;
    }
    return unwrap(res) as Message;
  }

  async deleteMessage(messageId: string) {
    unwrap(await this.sb.rpc("delete_message", { p_message: messageId }));
  }

  async markRead(conversationId: string) {
    unwrap(await this.sb.rpc("mark_conversation_read", { p_conversation: conversationId }));
  }

  async getAttachmentUrl(path: string) {
    const { data, error } = await this.sb.storage.from("attachments").createSignedUrl(path, 120);
    if (error || !data) throw toApiError({ message: error?.message ?? "not found", code: "PGRST116" });
    return data.signedUrl;
  }

  async listNotifications(limit = 50) {
    return (unwrap(await this.sb.rpc("list_my_notifications", { p_limit: limit })) ?? []) as NotificationItem[];
  }

  subscribe(handlers: RealtimeHandlers) {
    handlers.onStatus("connecting");
    let channel: ReturnType<SupabaseClient["channel"]> | null = null;
    let closed = false;
    void this.currentUserId().then((uid) => {
      if (closed || !uid) return;
      channel = this.sb
        .channel(`tt-${uid}-${Math.random().toString(36).slice(2, 8)}`)
        // INSERT/UPDATE respeitam a RLS de SELECT: cada usuário só recebe o que pode ver.
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, (p) =>
          handlers.onMessage(p.new as Message, "insert"),
        )
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "messages" }, (p) =>
          handlers.onMessage(p.new as Message, "update"),
        )
        // Só inclusões do próprio usuário. Eventos DELETE não são filtrados por
        // RLS no Realtime, por isso não são assinados (evita expor metadados).
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "conversation_members", filter: `user_id=eq.${uid}` },
          () => handlers.onMembershipChange(),
        )
        // Edição/arquivamento de grupos e canais dos quais o usuário participa.
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "conversations" }, () =>
          (handlers.onConversationChange ?? handlers.onMembershipChange)(),
        )
        .subscribe((status) => {
          if (status === "SUBSCRIBED") handlers.onStatus("online");
          else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") handlers.onStatus("offline");
        });
    });
    // Mantém o token do Realtime sincronizado com a sessão renovada.
    const { data: authSub } = this.sb.auth.onAuthStateChange((_e, session) => {
      if (session?.access_token) void this.sb.realtime.setAuth(session.access_token);
    });
    const onOnline = () => handlers.onStatus(channel ? "online" : "connecting");
    window.addEventListener("online", onOnline);
    return () => {
      closed = true;
      authSub.subscription.unsubscribe();
      window.removeEventListener("online", onOnline);
      if (channel) void this.sb.removeChannel(channel);
    };
  }

  // ---------------------------------------------------------------- Admin
  async createUser(input: CreateUserInput) {
    const { profile } = await postJson<{ profile: Profile }>("/api/admin/users", input);
    return profile;
  }

  async changePassword(userId: string, password: string) {
    await postJson(`/api/admin/users/${encodeURIComponent(userId)}/password`, { password });
  }

  async setUserActive(userId: string, active: boolean): Promise<Profile> {
    const { profile } = await postJson<{ profile: Profile }>(
      `/api/admin/users/${encodeURIComponent(userId)}/status`, { active },
    );
    return profile;
  }

  async deleteTestUser(userId: string, email: string): Promise<void> {
    await postJson(`/api/admin/users/${encodeURIComponent(userId)}/delete`, {
      email, confirm_test_account: true,
    });
  }

  async listGuestPermissions() {
    return unwrap(await this.sb.from("guest_permissions").select("*")) as GuestPermissions[];
  }

  async setGuestPermissions(p: GuestPermissions) {
    unwrap(
      await this.sb.rpc("set_guest_permissions", {
        p_user: p.user_id,
        p_can_start_direct: p.can_start_direct,
        p_can_send_attachments: p.can_send_attachments,
        p_can_view_prior_history: p.can_view_prior_history,
      }),
    );
  }

  async listCollective() {
    const rows = unwrap(
      await this.sb
        .from("conversations")
        .select(COLLECTIVE_COLUMNS)
        .neq("type", "direct")
        .order("name"),
    ) as unknown as CollectiveRow[];
    return rows.map(toCollective);
  }

  async getCollective(conversationId: string) {
    const row = unwrap(
      await this.sb.from("conversations").select(COLLECTIVE_COLUMNS).eq("id", conversationId).neq("type", "direct").maybeSingle(),
    ) as unknown as CollectiveRow | null;
    return row ? toCollective(row) : null;
  }

  async updateCollective(conversationId: string, input: CollectiveInput) {
    unwrap(
      await this.sb.rpc("update_collective_conversation", {
        p_conversation: conversationId,
        p_name: input.name,
        p_description: input.description,
        p_posting_policy: input.posting_policy ?? null,
      }),
    );
  }

  async setArchived(conversationId: string, archived: boolean) {
    unwrap(await this.sb.rpc("set_conversation_archived", { p_conversation: conversationId, p_archived: archived }));
  }

  async createCollective(input: { type: "group" | "channel"; name: string; description: string | null; memberIds: string[]; posting_policy?: PostingPolicy }) {
    const id = unwrap(
      await this.sb.rpc("create_collective_conversation", {
        p_type: input.type,
        p_name: input.name,
        p_description: input.description,
        p_member_ids: input.memberIds,
      }),
    ) as string;
    if (input.type === "channel" && input.posting_policy === "admins") {
      await this.updateCollective(id, { name: input.name, description: input.description, posting_policy: "admins" });
    }
    return id;
  }

  async setMembers(conversationId: string, add: string[], remove: string[]) {
    unwrap(await this.sb.rpc("set_conversation_members", { p_conversation: conversationId, p_add: add, p_remove: remove }));
  }

  async adminStats() {
    const rows = unwrap(await this.sb.rpc("admin_stats")) as AdminStats[];
    return rows[0];
  }

  async adminRecentActions(limit = 20) {
    return unwrap(await this.sb.rpc("admin_recent_actions", { p_limit: limit })) as AdminAction[];
  }

  // ------------------------------------------------------------ Auditoria
  async auditSearch(f: AuditFilters) {
    return unwrap(
      await this.sb.rpc("audit_search", {
        p_conversation: f.conversationId || null,
        p_sender: f.senderId || null,
        p_from: f.from || null,
        p_to: f.to || null,
        p_query: f.query?.trim() || null,
        p_only_deleted: !!f.onlyDeleted,
        p_limit: f.limit ?? 100,
        p_offset: f.offset ?? 0,
      }),
    ) as AuditRecord[];
  }

  async auditDeletedMessage(messageId: string): Promise<AuditRecord | null> {
    const rows = unwrap(await this.sb.rpc("audit_deleted_message", { p_message: messageId })) as AuditRecord[];
    return rows[0] ?? null;
  }

  async auditConversations() {
    return unwrap(await this.sb.rpc("audit_list_conversations")) as { id: string; type: string; name: string | null }[];
  }

  async auditAccessLog(limit = 100) {
    return unwrap(await this.sb.rpc("audit_access_log", { p_limit: limit })) as AuditAccessEntry[];
  }

  async auditAttachmentUrl(eventId: number) {
    const { url } = await postJson<{ url: string }>("/api/admin/audit/attachment", { eventId });
    return url;
  }

  async auditVerify() {
    const rows = unwrap(await this.sb.rpc("audit_verify_integrity")) as { ok: boolean; checked: number; first_invalid_seq: number | null }[];
    return rows[0];
  }
}
