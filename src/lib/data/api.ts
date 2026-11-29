import type {
  AdminAction, AdminStats, CollectiveInput, PostingPolicy, AuditAccessEntry, AuditFilters, AuditRecord, CollectiveConversation,
  ConversationSummary, CreateUserInput, GuestPermissions, Member, Message, NotificationItem,
  Profile, RealtimeHandlers, SendMessageInput,
} from "./types";
import type { Locale } from "../i18n";

/**
 * Contrato único de acesso a dados. Há duas implementações:
 *  - SupabaseApi: integração real (Auth, PostgreSQL com RLS, Realtime, Storage);
 *  - DemoApi: dados fictícios em memória, usados apenas no modo demonstração.
 * As telas dependem somente desta interface.
 */
export interface TeamTalkApi {
  readonly mode: "supabase" | "demo";

  // Sessão
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  currentUserId(): Promise<string | null>;
  completeFirstLogin(password: string): Promise<void>;
  getMyProfile(): Promise<Profile | null>;
  getMyGuestPermissions(): Promise<GuestPermissions | null>;
  acceptTerms(version: string): Promise<void>;
  setLocale(locale: Locale): Promise<void>;

  // Diretório e conversas
  listProfiles(): Promise<Profile[]>;
  listConversations(): Promise<ConversationSummary[]>;
  listMembers(conversationId: string): Promise<Member[]>;
  startDirect(otherUserId: string): Promise<string>;
  /** `after`: limite inferior (inclusive) — usado para não varrer histórico invisível (RN-005). */
  listMessages(conversationId: string, opts?: { before?: string; after?: string; limit?: number }): Promise<Message[]>;
  /** Data de entrada do usuário atual na conversa (null se não participa). */
  getMembershipStart(conversationId: string): Promise<string | null>;
  sendMessage(input: SendMessageInput): Promise<Message>;
  deleteMessage(messageId: string): Promise<void>;
  markRead(conversationId: string): Promise<void>;
  getAttachmentUrl(path: string): Promise<string>;
  listNotifications(limit?: number): Promise<NotificationItem[]>;
  subscribe(handlers: RealtimeHandlers): () => void;

  // Administração
  createUser(input: CreateUserInput): Promise<Profile>;
  changePassword(userId: string, password: string): Promise<void>;
  setUserActive(userId: string, active: boolean): Promise<Profile>;
  deleteTestUser(userId: string, email: string): Promise<void>;
  listGuestPermissions(): Promise<GuestPermissions[]>;
  setGuestPermissions(perms: GuestPermissions): Promise<void>;
  listCollective(): Promise<CollectiveConversation[]>;
  createCollective(input: { type: "group" | "channel"; name: string; description: string | null; memberIds: string[]; posting_policy?: PostingPolicy }): Promise<string>;
  setMembers(conversationId: string, add: string[], remove: string[]): Promise<void>;
  getCollective(conversationId: string): Promise<CollectiveConversation | null>;
  updateCollective(conversationId: string, input: CollectiveInput): Promise<void>;
  setArchived(conversationId: string, archived: boolean): Promise<void>;
  adminStats(): Promise<AdminStats>;
  adminRecentActions(limit?: number): Promise<AdminAction[]>;

  // Auditoria (cada chamada é registrada no servidor)
  auditSearch(filters: AuditFilters): Promise<AuditRecord[]>;
  /** View one deleted message through an admin-only, logged audit RPC. */
  auditDeletedMessage(messageId: string): Promise<AuditRecord | null>;
  auditConversations(): Promise<{ id: string; type: string; name: string | null }[]>;
  auditAccessLog(limit?: number): Promise<AuditAccessEntry[]>;
  auditAttachmentUrl(eventId: number): Promise<string>;
  auditVerify(): Promise<{ ok: boolean; checked: number; first_invalid_seq: number | null }>;

  // Somente demonstração
  resetDemo?(): void;
}

export const MAX_ATTACHMENT_BYTES = 15 * 1024 * 1024;
export const MIN_PASSWORD_LENGTH = 8;
