import type { Locale } from "../i18n";

export type Role = "admin" | "collaborator" | "guest";
export type ConversationType = "direct" | "group" | "channel";

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: Role;
  locale: Locale;
  terms_version: string | null;
  terms_accepted_at: string | null;
  /** First login with administrator-issued temporary password must rotate it. */
  password_change_required?: boolean;
  /** Account can be disabled without losing messages or audit history. */
  is_active?: boolean;
  created_at: string;
}

export interface GuestPermissions {
  user_id: string;
  can_start_direct: boolean;
  can_send_attachments: boolean;
  can_view_prior_history: boolean;
}

export type GuestPermissionFlag = "can_start_direct" | "can_send_attachments" | "can_view_prior_history";

export interface ConversationSummary {
  id: string;
  type: ConversationType;
  name: string | null;
  description: string | null;
  other_user_id: string | null;
  other_user_name: string | null;
  other_user_role: Role | null;
  member_count: number;
  last_message_body: string | null;
  last_message_sender_id: string | null;
  last_message_deleted: boolean | null;
  last_message_has_attachment: boolean | null;
  last_message_at: string | null;
  unread_count: number;
  created_at: string;
  /** Grupo/canal arquivado: histórico somente leitura. */
  archived_at?: string | null;
  /** Canais: "admins" = somente Administradores publicam. */
  posting_policy?: PostingPolicy;
}

export type PostingPolicy = "all" | "admins";

export interface Message {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string | null;
  attachment_path: string | null;
  attachment_name: string | null;
  attachment_size: number | null;
  attachment_mime: string | null;
  created_at: string;
  deleted_at: string | null;
}

export interface Member {
  user_id: string;
  full_name: string;
  email: string;
  role: Role;
  joined_at: string;
}

export interface NotificationItem {
  message_id: string;
  conversation_id: string;
  conversation_type: ConversationType;
  conversation_name: string | null;
  sender_id: string;
  sender_name: string;
  body: string | null;
  has_attachment: boolean;
  created_at: string;
  is_unread: boolean;
}

export interface CollectiveConversation {
  id: string;
  type: Exclude<ConversationType, "direct">;
  name: string;
  description: string | null;
  created_at: string;
  created_by: string | null;
  member_ids: string[];
  archived_at: string | null;
  posting_policy: PostingPolicy;
}

export interface CollectiveInput {
  name: string;
  description: string | null;
  posting_policy?: PostingPolicy;
}

export interface AuditRecord {
  event_id: number;
  message_id: string;
  conversation_id: string;
  conversation_type: ConversationType;
  conversation_name: string | null;
  sender_id: string;
  sender_name: string;
  sender_email: string;
  body: string | null;
  attachment_name: string | null;
  attachment_size: number | null;
  attachment_mime: string | null;
  has_attachment: boolean;
  message_created_at: string;
  deleted_at: string | null;
  hash: string;
}

export interface AuditFilters {
  conversationId?: string | null;
  senderId?: string | null;
  from?: string | null;
  to?: string | null;
  query?: string | null;
  onlyDeleted?: boolean;
  limit?: number;
  offset?: number;
}

export interface AuditAccessEntry {
  id: number;
  admin_id: string;
  admin_email: string;
  action: string;
  filters: Record<string, unknown>;
  result_count: number | null;
  accessed_at: string;
}

export interface AdminAction {
  id: number;
  actor_id: string | null;
  actor_name: string | null;
  action: string;
  target_user_id: string | null;
  target_name: string | null;
  target_id: string | null;
  details: Record<string, unknown>;
  occurred_at: string;
}

export interface AdminStats {
  users: number;
  guests: number;
  conversations: number;
  messages_today: number;
}

export interface CreateUserInput {
  full_name: string;
  email: string;
  role: Role;
  password: string;
  guest?: Omit<GuestPermissions, "user_id">;
}

export interface SendMessageInput {
  id: string;
  conversationId: string;
  body: string | null;
  file?: File | null;
}

export type RealtimeStatus = "connecting" | "online" | "offline";

export interface RealtimeHandlers {
  onMessage: (message: Message, kind: "insert" | "update") => void;
  onMembershipChange: () => void;
  /** Nome, descrição, arquivamento ou política de publicação mudaram. */
  onConversationChange?: () => void;
  onStatus: (status: RealtimeStatus) => void;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public code: "unauthorized" | "forbidden" | "not_found" | "duplicate" | "validation" | "network" | "unknown" = "unknown",
  ) {
    super(message);
    this.name = "ApiError";
  }
}
