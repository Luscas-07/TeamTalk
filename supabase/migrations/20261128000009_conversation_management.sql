-- =============================================================================
-- TeamTalk — 0009: gestão de grupos e canais pelo Administrador
--   * editar nome e descrição;
--   * arquivar / reativar (no lugar de excluir — preserva mensagens e auditoria);
--   * canais: definir quem pode publicar (todos os participantes ou só Admin);
--   * toda mudança fica registrada em audit.admin_actions com antes/depois.
-- Migração ADITIVA: código anterior continua funcionando. Reversão manual em
-- supabase/rollbacks/20261128000009_conversation_management_down.sql.
-- Decisões ainda em aberto (não implementadas como regra): papéis de moderação
-- por grupo/canal e exclusão definitiva — ver docs/DECISOES_PENDENTES_UX.md.
-- =============================================================================

alter table public.conversations
  add column if not exists archived_at timestamptz,
  add column if not exists archived_by uuid references public.profiles (id),
  add column if not exists posting_policy text not null default 'all';

alter table public.conversations
  add constraint conversations_posting_policy_valid
    check (posting_policy in ('all', 'admins')),
  -- Só canais têm restrição de publicação; conversas 1:1 não são arquiváveis.
  add constraint conversations_posting_policy_scope
    check (posting_policy = 'all' or type = 'channel'),
  add constraint conversations_direct_not_archived
    check (type <> 'direct' or archived_at is null);

-- ---------------------------------------------------------------------------
-- Quem pode publicar: participante habilitado (senha + termos), conversa ativa
-- e, em canais restritos, somente Administrador.
-- ---------------------------------------------------------------------------
create or replace function public.can_post(p_conversation uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.terms_ok()
     and public.is_member(p_conversation)
     and exists (
       select 1 from public.conversations c
       where c.id = p_conversation
         and c.archived_at is null
         and (c.posting_policy = 'all' or public.is_admin())
     )
$$;
revoke all on function public.can_post(uuid) from public, anon;
grant execute on function public.can_post(uuid) to authenticated;

drop policy if exists messages_insert on public.messages;
create policy messages_insert on public.messages
  for insert to authenticated
  with check (
    sender_id = auth.uid()
    and public.can_post(conversation_id)
    and (
      attachment_path is null
      or not public.is_guest()
      or public.guest_flag('send_attachments')
    )
  );

create or replace function public.can_upload_attachment(p_name text)
returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare v_folder text := split_part(p_name, '/', 1);
begin
  if v_folder !~ '^[0-9a-fA-F-]{36}$' then
    return false;
  end if;
  return public.can_post(v_folder::uuid)
     and (not public.is_guest() or public.guest_flag('send_attachments'));
end $$;
revoke execute on function public.can_upload_attachment(text) from public, anon;
grant execute on function public.can_upload_attachment(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Edição (nome, descrição e, em canais, política de publicação)
-- ---------------------------------------------------------------------------
create or replace function public.update_collective_conversation(
  p_conversation uuid, p_name text, p_description text, p_posting_policy text default null
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_old public.conversations;
  v_name text := btrim(coalesce(p_name, ''));
  v_desc text := nullif(btrim(coalesce(p_description, '')), '');
  v_policy text;
begin
  if not public.is_admin() then
    raise exception 'apenas Administradores editam grupos e canais' using errcode = '42501';
  end if;
  select * into v_old from public.conversations where id = p_conversation for update;
  if v_old.id is null or v_old.type = 'direct' then
    raise exception 'conversa não encontrada' using errcode = 'P0002';
  end if;
  if v_old.archived_at is not null then
    raise exception 'reative a conversa antes de editá-la';
  end if;
  v_policy := coalesce(p_posting_policy, v_old.posting_policy);
  if v_old.type <> 'channel' and v_policy <> 'all' then
    raise exception 'restrição de publicação disponível apenas para canais';
  end if;

  update public.conversations
     set name = v_name, description = v_desc, posting_policy = v_policy
   where id = p_conversation;

  perform audit.log_admin_action(auth.uid(), 'conversation_updated', null, p_conversation::text,
    jsonb_build_object(
      'type', v_old.type,
      'before', jsonb_build_object('name', v_old.name, 'description', v_old.description, 'posting_policy', v_old.posting_policy),
      'after', jsonb_build_object('name', v_name, 'description', v_desc, 'posting_policy', v_policy)
    ));
end $$;

-- ---------------------------------------------------------------------------
-- Arquivar / reativar. Nada é apagado: mensagens, participantes e auditoria
-- permanecem; o histórico fica somente leitura para os participantes.
-- ---------------------------------------------------------------------------
create or replace function public.set_conversation_archived(p_conversation uuid, p_archived boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
declare v_old public.conversations;
begin
  if not public.is_admin() then
    raise exception 'apenas Administradores arquivam grupos e canais' using errcode = '42501';
  end if;
  select * into v_old from public.conversations where id = p_conversation for update;
  if v_old.id is null or v_old.type = 'direct' then
    raise exception 'conversa não encontrada' using errcode = 'P0002';
  end if;
  if p_archived = (v_old.archived_at is not null) then
    return; -- idempotente
  end if;

  update public.conversations
     set archived_at = case when p_archived then now() end,
         archived_by = case when p_archived then auth.uid() end
   where id = p_conversation;

  perform audit.log_admin_action(auth.uid(),
    case when p_archived then 'conversation_archived' else 'conversation_unarchived' end,
    null, p_conversation::text,
    jsonb_build_object('type', v_old.type, 'name', v_old.name));
end $$;

-- Participantes: igual à versão anterior, mas bloqueada em conversa arquivada.
create or replace function public.set_conversation_members(
  p_conversation uuid, p_add uuid[], p_remove uuid[]
) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'apenas Administradores gerenciam participantes' using errcode = '42501';
  end if;
  if public.conversation_kind(p_conversation) is distinct from 'group'
     and public.conversation_kind(p_conversation) is distinct from 'channel' then
    raise exception 'participantes de conversas 1:1 não podem ser alterados';
  end if;
  if exists (select 1 from public.conversations where id = p_conversation and archived_at is not null) then
    raise exception 'reative a conversa antes de alterar participantes';
  end if;

  insert into public.conversation_members (conversation_id, user_id, added_by)
  select p_conversation, u, auth.uid()
  from unnest(coalesce(p_add, '{}')) u
  where exists (select 1 from public.profiles p where p.id = u and p.is_active)
  on conflict do nothing;

  delete from public.conversation_members
   where conversation_id = p_conversation
     and user_id = any(coalesce(p_remove, '{}'));

  perform audit.log_admin_action(auth.uid(), 'members_changed', null, p_conversation::text,
    jsonb_build_object('added', coalesce(p_add, '{}'), 'removed', coalesce(p_remove, '{}')));
end $$;

-- ---------------------------------------------------------------------------
-- Lista de conversas: inclui arquivamento e política de publicação.
-- (O tipo de retorno muda, por isso DROP + CREATE; regras de 0008 mantidas.)
-- ---------------------------------------------------------------------------
drop function if exists public.list_my_conversations();
create function public.list_my_conversations()
returns table (
  id uuid,
  type public.conversation_type,
  name text,
  description text,
  other_user_id uuid,
  other_user_name text,
  other_user_role public.user_role,
  member_count integer,
  last_message_body text,
  last_message_sender_id uuid,
  last_message_deleted boolean,
  last_message_has_attachment boolean,
  last_message_at timestamptz,
  unread_count integer,
  created_at timestamptz,
  archived_at timestamptz,
  posting_policy text
)
language sql stable security definer set search_path = ''
as $$
  with mine as (
    select m.conversation_id, m.joined_at, m.last_read_at,
           (public.my_role() = 'guest' and not public.guest_flag('prior_history')) as limited
    from public.conversation_members m
    where m.user_id = auth.uid() and public.password_ready()
  )
  select
    c.id, c.type, c.name, c.description,
    o.id, o.full_name, o.role,
    (select count(*)::int from public.conversation_members x where x.conversation_id = c.id),
    lm.body, lm.sender_id, lm.deleted_at is not null, lm.attachment_path is not null, lm.created_at,
    (select count(*)::int from public.messages u
      where u.conversation_id = c.id
        and u.created_at > mine.last_read_at
        and u.sender_id <> auth.uid()
        and u.deleted_at is null
        and (not mine.limited or u.created_at >= mine.joined_at)),
    c.created_at,
    c.archived_at,
    c.posting_policy
  from mine
  join public.conversations c on c.id = mine.conversation_id
  left join lateral (
    select p.* from public.conversation_members om
    join public.profiles p on p.id = om.user_id
    where c.type = 'direct' and om.conversation_id = c.id and om.user_id <> auth.uid()
    limit 1
  ) o on true
  left join lateral (
    select msg.* from public.messages msg
    where msg.conversation_id = c.id
      and (not mine.limited or msg.created_at >= mine.joined_at)
    order by msg.created_at desc
    limit 1
  ) lm on true
  order by coalesce(lm.created_at, c.created_at) desc
$$;

revoke all on function public.list_my_conversations() from public, anon;
grant execute on function public.list_my_conversations() to authenticated;

revoke all on function
  public.update_collective_conversation(uuid, text, text, text),
  public.set_conversation_archived(uuid, boolean),
  public.set_conversation_members(uuid, uuid[], uuid[])
from public, anon;
grant execute on function
  public.update_collective_conversation(uuid, text, text, text),
  public.set_conversation_archived(uuid, boolean),
  public.set_conversation_members(uuid, uuid[], uuid[])
to authenticated;

-- Atualizações de nome/arquivamento chegam em tempo real (filtradas por RLS).
do $$ begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'conversations'
  ) then
    alter publication supabase_realtime add table public.conversations;
  end if;
end $$;
