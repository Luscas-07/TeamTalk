-- =============================================================================
-- TeamTalk — 0001: esquema principal (perfis, permissões, conversas, mensagens)
-- Requisitos: RF-001..RF-018, RN-001..RN-016, RNF-001, RNF-002, RNF-005
-- Revisão obrigatória do Backend (@alvessarthur) antes de aplicar em qualquer
-- projeto Supabase. NÃO aplicar em produção sem autorização do Tech Lead.
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Tipos
-- ---------------------------------------------------------------------------
create type public.user_role as enum ('admin', 'collaborator', 'guest');
create type public.conversation_type as enum ('direct', 'group', 'channel');

-- ---------------------------------------------------------------------------
-- Perfis (1:1 com auth.users). Criados somente pelo trigger de cadastro
-- (conta criada pelo Administrador via API administrativa) ou pelo
-- procedimento manual do primeiro Administrador (RN-013).
-- A senha NUNCA fica aqui: o hash é mantido pelo Supabase Auth (RNF-001).
-- ---------------------------------------------------------------------------
create table public.profiles (
  id                 uuid primary key references auth.users (id) on delete restrict,
  email              text not null unique,
  full_name          text not null check (char_length(full_name) between 2 and 120),
  role               public.user_role not null,
  locale             text not null default 'pt-BR' check (locale in ('pt-BR', 'en')),
  terms_version      text,
  terms_accepted_at  timestamptz,
  created_at         timestamptz not null default now(),
  created_by         uuid references public.profiles (id)
);

comment on table public.profiles is
  'Perfis TeamTalk. Sem edição/desativação pela interface (PD-16, RN-016).';

-- Permissões do Convidado (RF-007, RN-004, RN-005). Participar de grupos e
-- canais específicos é representado pela própria associação em
-- conversation_members, gerenciada somente pelo Administrador.
create table public.guest_permissions (
  user_id                 uuid primary key references public.profiles (id) on delete cascade,
  can_start_direct        boolean not null default false,
  can_send_attachments    boolean not null default false,
  can_view_prior_history  boolean not null default false,
  updated_at              timestamptz not null default now(),
  updated_by              uuid references public.profiles (id)
);

-- Registro de aceite dos termos (RF-005, RN-003). Somente inserção.
create table public.terms_acceptances (
  id             bigint generated always as identity primary key,
  user_id        uuid not null references public.profiles (id) on delete restrict,
  terms_version  text not null,
  accepted_at    timestamptz not null default now(),
  user_agent     text
);

-- ---------------------------------------------------------------------------
-- Conversas: 1:1 (direct), grupos e canais
-- ---------------------------------------------------------------------------
create table public.conversations (
  id               uuid primary key default gen_random_uuid(),
  type             public.conversation_type not null,
  name             text,
  description      text check (description is null or char_length(description) <= 280),
  direct_key       text unique,
  created_by       uuid not null references public.profiles (id),
  created_at       timestamptz not null default now(),
  last_message_at  timestamptz,
  constraint conversations_direct_key check ((type = 'direct') = (direct_key is not null)),
  constraint conversations_named check (
    type = 'direct' or (name is not null and char_length(name) between 2 and 80)
  )
);

create table public.conversation_members (
  conversation_id  uuid not null references public.conversations (id) on delete cascade,
  user_id          uuid not null references public.profiles (id) on delete cascade,
  joined_at        timestamptz not null default now(),
  added_by         uuid references public.profiles (id),
  last_read_at     timestamptz not null default now(),
  primary key (conversation_id, user_id)
);
create index conversation_members_user_idx on public.conversation_members (user_id);

-- ---------------------------------------------------------------------------
-- Mensagens. O id pode ser gerado no cliente (UUID) para permitir reenvio
-- idempotente após falha de conexão (RF-008, tratamento de falhas).
-- Não há edição (RN-010). "Apagar" é lógico: o conteúdo some para os
-- participantes e permanece na auditoria (RF-014, RN-008, RN-009).
-- ---------------------------------------------------------------------------
create table public.messages (
  id               uuid primary key default gen_random_uuid(),
  conversation_id  uuid not null references public.conversations (id) on delete restrict,
  sender_id        uuid not null references public.profiles (id),
  body             text check (body is null or char_length(body) <= 4000),
  attachment_path  text,
  attachment_name  text check (attachment_name is null or char_length(attachment_name) <= 255),
  attachment_size  integer check (attachment_size is null or attachment_size between 1 and 15728640),
  attachment_mime  text,
  created_at       timestamptz not null default now(),
  deleted_at       timestamptz,
  constraint messages_has_content check (
    deleted_at is not null
    or char_length(btrim(coalesce(body, ''))) > 0
    or attachment_path is not null
  )
);
create index messages_conversation_created_idx on public.messages (conversation_id, created_at desc);
create index messages_attachment_path_idx on public.messages (attachment_path) where attachment_path is not null;

-- ---------------------------------------------------------------------------
-- Funções auxiliares de autorização (SECURITY DEFINER para evitar recursão
-- de RLS). Todas usam search_path vazio e nomes qualificados.
-- ---------------------------------------------------------------------------
create or replace function public.my_role()
returns public.user_role
language sql stable security definer set search_path = ''
as $$ select p.role from public.profiles p where p.id = auth.uid() $$;

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce(public.my_role() = 'admin', false) $$;

create or replace function public.is_guest()
returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce(public.my_role() = 'guest', false) $$;

-- Termos aceitos (ou Administrador, que não passa pelo aceite — RF-005).
create or replace function public.terms_ok()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and (p.role = 'admin' or p.terms_accepted_at is not null)
  )
$$;

create or replace function public.guest_flag(p_flag text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((
    select case p_flag
      when 'start_direct'      then g.can_start_direct
      when 'send_attachments'  then g.can_send_attachments
      when 'prior_history'     then g.can_view_prior_history
      else false end
    from public.guest_permissions g
    where g.user_id = auth.uid()
  ), false)
$$;

create or replace function public.is_member(p_conversation uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.conversation_members m
    where m.conversation_id = p_conversation and m.user_id = auth.uid()
  )
$$;

create or replace function public.conversation_kind(p_conversation uuid)
returns public.conversation_type
language sql stable security definer set search_path = ''
as $$ select c.type from public.conversations c where c.id = p_conversation $$;

-- Mensagem visível para o usuário atual (RF-009, RN-005: histórico anterior
-- à entrada do Convidado só com permissão).
create or replace function public.can_see_message(p_conversation uuid, p_created_at timestamptz)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.conversation_members m
    join public.profiles p on p.id = m.user_id
    where m.conversation_id = p_conversation
      and m.user_id = auth.uid()
      and (
        p.role <> 'guest'
        or p_created_at >= m.joined_at
        or public.guest_flag('prior_history')
      )
  )
$$;

-- Convidado só enxerga perfis com quem divide conversa, a menos que possa
-- iniciar conversas 1:1 (precisa escolher o destinatário).
create or replace function public.can_see_profile(p_profile uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select
    p_profile = auth.uid()
    or (public.my_role() in ('admin', 'collaborator'))
    or (public.is_guest() and public.guest_flag('start_direct'))
    or exists (
      select 1
      from public.conversation_members a
      join public.conversation_members b on b.conversation_id = a.conversation_id
      where a.user_id = auth.uid() and b.user_id = p_profile
    )
$$;

-- ---------------------------------------------------------------------------
-- Gatilhos de integridade das mensagens
-- ---------------------------------------------------------------------------
create or replace function public.messages_before_insert()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  -- O horário é sempre do servidor; não aceita mensagens retroativas.
  new.created_at := now();
  new.deleted_at := null;
  if auth.uid() is not null and new.sender_id is distinct from auth.uid() then
    raise exception 'sender_id deve ser o usuário autenticado' using errcode = '42501';
  end if;
  if new.attachment_path is not null
     and split_part(new.attachment_path, '/', 1) <> new.conversation_id::text then
    raise exception 'anexo fora da pasta da conversa' using errcode = '42501';
  end if;
  return new;
end $$;

create trigger messages_before_insert
before insert on public.messages
for each row execute function public.messages_before_insert();

-- Única alteração permitida: apagar logicamente (conteúdo removido).
create or replace function public.messages_before_update()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if old.deleted_at is null
     and new.deleted_at is not null
     and new.id = old.id
     and new.conversation_id = old.conversation_id
     and new.sender_id = old.sender_id
     and new.created_at = old.created_at
     and new.body is null
     and new.attachment_path is null
     and new.attachment_name is null
     and new.attachment_size is null
     and new.attachment_mime is null then
    return new;
  end if;
  raise exception 'mensagens não podem ser editadas (RN-010)' using errcode = '42501';
end $$;

create trigger messages_before_update
before update on public.messages
for each row execute function public.messages_before_update();

create or replace function public.forbid_delete()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  raise exception 'exclusão definitiva não permitida em %', tg_table_name using errcode = '42501';
end $$;

create trigger messages_no_delete
before delete on public.messages
for each row execute function public.forbid_delete();

create trigger terms_acceptances_no_delete
before update or delete on public.terms_acceptances
for each row execute function public.forbid_delete();

create or replace function public.messages_after_insert()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.conversations
     set last_message_at = new.created_at
   where id = new.conversation_id;
  return null;
end $$;

create trigger messages_after_insert
after insert on public.messages
for each row execute function public.messages_after_insert();

-- ---------------------------------------------------------------------------
-- Row Level Security (RNF-002). Toda escrita sensível passa por RPCs
-- SECURITY DEFINER com validação explícita de perfil.
-- ---------------------------------------------------------------------------
alter table public.profiles             enable row level security;
alter table public.guest_permissions    enable row level security;
alter table public.terms_acceptances    enable row level security;
alter table public.conversations        enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages             enable row level security;

-- Nenhum acesso anônimo às tabelas da aplicação.
revoke all on public.profiles, public.guest_permissions, public.terms_acceptances,
  public.conversations, public.conversation_members, public.messages from anon;

create policy profiles_select on public.profiles
  for select to authenticated
  using (public.can_see_profile(id));

create policy guest_permissions_select on public.guest_permissions
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

create policy terms_acceptances_select on public.terms_acceptances
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- Admin vê grupos/canais (para gerenciá-los), mas não conversas 1:1 alheias.
create policy conversations_select on public.conversations
  for select to authenticated
  using (public.is_member(id) or (public.is_admin() and type <> 'direct'));

create policy conversation_members_select on public.conversation_members
  for select to authenticated
  using (
    public.is_member(conversation_id)
    or (public.is_admin() and public.conversation_kind(conversation_id) <> 'direct')
  );

create policy messages_select on public.messages
  for select to authenticated
  using (public.can_see_message(conversation_id, created_at));

create policy messages_insert on public.messages
  for insert to authenticated
  with check (
    sender_id = auth.uid()
    and public.terms_ok()
    and public.is_member(conversation_id)
    and (
      attachment_path is null
      or not public.is_guest()
      or public.guest_flag('send_attachments')
    )
  );

-- Sem políticas de UPDATE/DELETE: alterações apenas via RPC.
