-- REVERSÃO MANUAL de 20261128000009_conversation_management.sql
-- Executar somente com autorização do Tech Lead. Não apaga mensagens nem
-- registros de auditoria; remove apenas as colunas/funções novas.
-- ATENÇÃO: conversas arquivadas voltam a aceitar mensagens após a reversão.
begin;

alter publication supabase_realtime drop table public.conversations;

drop function if exists public.update_collective_conversation(uuid, text, text, text);
drop function if exists public.set_conversation_archived(uuid, boolean);

drop policy if exists messages_insert on public.messages;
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

create or replace function public.can_upload_attachment(p_name text)
returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare v_folder text := split_part(p_name, '/', 1);
begin
  if v_folder !~ '^[0-9a-fA-F-]{36}$' then
    return false;
  end if;
  return public.terms_ok()
     and public.is_member(v_folder::uuid)
     and (not public.is_guest() or public.guest_flag('send_attachments'));
end $$;
revoke execute on function public.can_upload_attachment(text) from public, anon;
grant execute on function public.can_upload_attachment(text) to authenticated;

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

  insert into public.conversation_members (conversation_id, user_id, added_by)
  select p_conversation, u, auth.uid()
  from unnest(coalesce(p_add, '{}')) u
  where exists (select 1 from public.profiles p where p.id = u)
  on conflict do nothing;

  delete from public.conversation_members
   where conversation_id = p_conversation
     and user_id = any(coalesce(p_remove, '{}'));

  perform audit.log_admin_action(auth.uid(), 'members_changed', null, p_conversation::text,
    jsonb_build_object('added', coalesce(p_add, '{}'), 'removed', coalesce(p_remove, '{}')));
end $$;

drop function if exists public.can_post(uuid);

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
  created_at timestamptz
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
    c.created_at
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

alter table public.conversations
  drop constraint if exists conversations_direct_not_archived,
  drop constraint if exists conversations_posting_policy_scope,
  drop constraint if exists conversations_posting_policy_valid,
  drop column if exists posting_policy,
  drop column if exists archived_by,
  drop column if exists archived_at;

commit;
