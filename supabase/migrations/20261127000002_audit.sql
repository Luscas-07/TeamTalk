-- =============================================================================
-- TeamTalk — 0002: auditoria corporativa
-- RF-017, RF-018, RNF-004, RNF-005, RNF-006, RN-008, RN-009, RN-011
--
-- * Schema "audit" separado e NÃO exposto pela API (PostgREST expõe "public").
--   Nenhum papel de cliente (anon/authenticated) tem privilégio direto nele.
-- * Consulta somente via RPCs SECURITY DEFINER que exigem Administrador e
--   registram o acesso (quem, quando, quais filtros, quantos resultados).
-- * Registros imutáveis (gatilhos bloqueiam UPDATE/DELETE) e encadeados por
--   hash SHA-256, permitindo detectar adulteração (integridade).
-- * Retenção indefinida (PD-05). Validação de LGPD pendente — ver docs.
-- =============================================================================

create schema if not exists audit;
revoke all on schema audit from public, anon, authenticated;

-- Eventos de mensagens (criação e exclusão lógica). Guardam um retrato do
-- conteúdo, do remetente e da conversa no momento do evento.
create table audit.message_events (
  id                  bigint generated always as identity primary key,
  seq                 bigint not null unique,
  event               text not null check (event in ('created', 'deleted')),
  message_id          uuid not null,
  conversation_id     uuid not null,
  conversation_type   public.conversation_type not null,
  conversation_name   text,
  sender_id           uuid not null,
  sender_name         text not null,
  sender_email        text not null,
  body                text,
  attachment_path     text,
  attachment_name     text,
  attachment_size     integer,
  attachment_mime     text,
  message_created_at  timestamptz not null,
  occurred_at         timestamptz not null default now(),
  prev_hash           text,
  hash                text not null
);
create index message_events_conv_idx on audit.message_events (conversation_id, message_created_at);
create index message_events_sender_idx on audit.message_events (sender_id);
create index message_events_message_idx on audit.message_events (message_id);

-- Registro de quem consultou a auditoria (RNF-004).
create table audit.access_log (
  id            bigint generated always as identity primary key,
  admin_id      uuid not null,
  admin_email   text not null,
  action        text not null,
  filters       jsonb not null default '{}'::jsonb,
  result_count  integer,
  accessed_at   timestamptz not null default now()
);
create index access_log_accessed_idx on audit.access_log (accessed_at desc);

-- Ações administrativas (cadastro, senha, permissões, grupos/canais).
create table audit.admin_actions (
  id              bigint generated always as identity primary key,
  actor_id        uuid,
  action          text not null,
  target_user_id  uuid,
  target_id       text,
  details         jsonb not null default '{}'::jsonb,
  occurred_at     timestamptz not null default now()
);
create index admin_actions_occurred_idx on audit.admin_actions (occurred_at desc);

-- Imutabilidade (RNF-005). Vale inclusive para service_role.
create trigger message_events_immutable before update or delete on audit.message_events
  for each row execute function public.forbid_delete();
create trigger access_log_immutable before update or delete on audit.access_log
  for each row execute function public.forbid_delete();
create trigger admin_actions_immutable before update or delete on audit.admin_actions
  for each row execute function public.forbid_delete();

create or replace function audit.forbid_truncate()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'TRUNCATE não permitido em registros de auditoria' using errcode = '42501';
end $$;

create trigger message_events_no_truncate before truncate on audit.message_events
  for each statement execute function audit.forbid_truncate();
create trigger access_log_no_truncate before truncate on audit.access_log
  for each statement execute function audit.forbid_truncate();
create trigger admin_actions_no_truncate before truncate on audit.admin_actions
  for each statement execute function audit.forbid_truncate();

-- ---------------------------------------------------------------------------
-- Encadeamento por hash
-- ---------------------------------------------------------------------------
create or replace function audit.event_digest(e audit.message_events)
returns text
language sql immutable set search_path = ''
as $$
  select encode(extensions.digest(
    concat_ws('|',
      coalesce(e.prev_hash, 'GENESIS'),
      e.seq::text,
      e.event,
      e.message_id::text,
      e.conversation_id::text,
      e.sender_id::text,
      coalesce(e.body, ''),
      coalesce(e.attachment_path, ''),
      coalesce(e.attachment_size::text, ''),
      to_char(e.message_created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US'),
      to_char(e.occurred_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US')
    ), 'sha256'), 'hex')
$$;

create or replace function audit.message_events_chain()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_last audit.message_events;
begin
  -- Serializa a cadeia: um evento por vez recebe o próximo número.
  perform pg_advisory_xact_lock(hashtext('audit.message_events'));
  select * into v_last from audit.message_events order by seq desc limit 1;
  new.occurred_at := now();
  new.seq := coalesce(v_last.seq, 0) + 1;
  new.prev_hash := v_last.hash;
  new.hash := audit.event_digest(new);
  return new;
end $$;

create trigger message_events_chain before insert on audit.message_events
  for each row execute function audit.message_events_chain();

-- ---------------------------------------------------------------------------
-- Captura automática a partir de public.messages
-- ---------------------------------------------------------------------------
create or replace function audit.capture_message_event()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_src public.messages;
  v_event text;
  v_conv public.conversations;
  v_sender public.profiles;
begin
  if tg_op = 'INSERT' then
    v_src := new; v_event := 'created';
  elsif tg_op = 'UPDATE' and old.deleted_at is null and new.deleted_at is not null then
    v_src := old; v_event := 'deleted';   -- conteúdo original preservado
  else
    return null;
  end if;

  select * into v_conv from public.conversations where id = v_src.conversation_id;
  select * into v_sender from public.profiles where id = v_src.sender_id;

  insert into audit.message_events (
    seq, event, message_id, conversation_id, conversation_type, conversation_name,
    sender_id, sender_name, sender_email, body, attachment_path, attachment_name,
    attachment_size, attachment_mime, message_created_at, hash
  ) values (
    0, v_event, v_src.id, v_src.conversation_id, v_conv.type, v_conv.name,
    v_src.sender_id, v_sender.full_name, v_sender.email, v_src.body, v_src.attachment_path,
    v_src.attachment_name, v_src.attachment_size, v_src.attachment_mime, v_src.created_at, ''
  );
  return null;
end $$;

create trigger messages_audit_insert after insert on public.messages
  for each row execute function audit.capture_message_event();
create trigger messages_audit_update after update on public.messages
  for each row execute function audit.capture_message_event();

-- Ações administrativas: função utilitária interna.
create or replace function audit.log_admin_action(
  p_actor uuid, p_action text, p_target_user uuid, p_target_id text, p_details jsonb
) returns void
language sql security definer set search_path = ''
as $$
  insert into audit.admin_actions (actor_id, action, target_user_id, target_id, details)
  values (p_actor, p_action, p_target_user, p_target_id, coalesce(p_details, '{}'::jsonb))
$$;

create or replace function audit.log_access(p_action text, p_filters jsonb, p_count integer)
returns void
language plpgsql security definer set search_path = ''
as $$
declare v_email text;
begin
  select email into v_email from public.profiles where id = auth.uid();
  insert into audit.access_log (admin_id, admin_email, action, filters, result_count)
  values (auth.uid(), coalesce(v_email, '?'), p_action, coalesce(p_filters, '{}'::jsonb), p_count);
end $$;

revoke all on all tables in schema audit from public, anon, authenticated;
revoke all on all functions in schema audit from public, anon, authenticated;
