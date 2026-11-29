-- =============================================================================
-- TeamTalk — 0003: integração com Supabase Auth e funções (RPC) da aplicação
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Cadastro: o perfil nasce do app_metadata, que só pode ser definido pela
-- API administrativa (service_role) — nunca por autocadastro (RN-001).
-- Contas sem "tt_role" não recebem perfil e não acessam o app.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_role public.user_role;
  v_creator uuid;
  v_name text;
begin
  if new.raw_app_meta_data ? 'tt_role' then
    v_role := (new.raw_app_meta_data ->> 'tt_role')::public.user_role;
    v_creator := nullif(new.raw_app_meta_data ->> 'tt_created_by', '')::uuid;
    v_name := coalesce(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1));

    -- Somente um Administrador existente pode ter criado a conta.
    if v_creator is null or not exists (
      select 1 from public.profiles p where p.id = v_creator and p.role = 'admin'
    ) then
      raise exception 'conta TeamTalk precisa ser criada por um Administrador' using errcode = '42501';
    end if;

    insert into public.profiles (id, email, full_name, role, locale, created_by)
    values (
      new.id, lower(new.email), v_name, v_role,
      coalesce(nullif(new.raw_user_meta_data ->> 'locale', ''), 'pt-BR'),
      v_creator
    );

    if v_role = 'guest' then
      insert into public.guest_permissions (user_id, can_start_direct, can_send_attachments, can_view_prior_history, updated_by)
      values (
        new.id,
        coalesce((new.raw_app_meta_data -> 'tt_guest' ->> 'can_start_direct')::boolean, false),
        coalesce((new.raw_app_meta_data -> 'tt_guest' ->> 'can_send_attachments')::boolean, false),
        coalesce((new.raw_app_meta_data -> 'tt_guest' ->> 'can_view_prior_history')::boolean, false),
        v_creator
      );
    end if;

    perform audit.log_admin_action(v_creator, 'user_created', new.id, null,
      jsonb_build_object('role', v_role, 'email', lower(new.email)));
  end if;
  return new;
end $$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_auth_user();

-- ---------------------------------------------------------------------------
-- RF-004 / RN-002: Colaborador e Convidado não alteram a própria senha.
-- O Supabase Auth permite, por padrão, que qualquer usuário logado troque a
-- senha via API. Para impedir isso no banco, toda troca de senha de um
-- usuário TeamTalk exige uma autorização de uso único, emitida pelo servidor
-- (rota administrativa) logo antes da chamada à API administrativa.
-- ---------------------------------------------------------------------------
create table public.password_change_grants (
  user_id     uuid primary key references public.profiles (id) on delete cascade,
  granted_by  uuid not null references public.profiles (id),
  expires_at  timestamptz not null
);
alter table public.password_change_grants enable row level security;
revoke all on public.password_change_grants from anon, authenticated;

create or replace function public.guard_password_change()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare v_grant public.password_change_grants;
begin
  if new.encrypted_password is distinct from old.encrypted_password
     and coalesce(old.encrypted_password, '') <> ''
     and exists (select 1 from public.profiles p where p.id = new.id) then
    delete from public.password_change_grants g
     where g.user_id = new.id and g.expires_at > now()
    returning * into v_grant;
    if v_grant.user_id is null then
      raise exception 'troca de senha permitida somente pelo Administrador (RN-002)' using errcode = '42501';
    end if;
    perform audit.log_admin_action(v_grant.granted_by, 'password_changed', new.id, null, '{}'::jsonb);
  end if;
  return new;
end $$;

create trigger guard_password_change
before update of encrypted_password on auth.users
for each row execute function public.guard_password_change();

-- Chamada somente pelo servidor (service_role) após validar o Administrador.
create or replace function public.grant_password_change(p_admin uuid, p_user uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.profiles where id = p_admin and role = 'admin') then
    raise exception 'apenas Administradores' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles where id = p_user and role in ('collaborator', 'guest')) then
    -- Senha de Administrador: procedimento manual da equipe (RN-013).
    raise exception 'só é possível alterar senhas de Colaboradores e Convidados' using errcode = '42501';
  end if;
  insert into public.password_change_grants (user_id, granted_by, expires_at)
  values (p_user, p_admin, now() + interval '60 seconds')
  on conflict (user_id) do update set granted_by = excluded.granted_by, expires_at = excluded.expires_at;
end $$;

-- Primeiro Administrador (RN-013): executar no SQL Editor do Supabase, após
-- criar o usuário em Authentication > Users. Só funciona se ainda não houver
-- Administrador. Não exposto à API.
create or replace function public.bootstrap_first_admin(p_email text, p_full_name text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare v_id uuid;
begin
  if exists (select 1 from public.profiles where role = 'admin') then
    raise exception 'já existe um Administrador; use a interface para criar outros';
  end if;
  select id into v_id from auth.users where lower(email) = lower(p_email);
  if v_id is null then
    raise exception 'usuário % não encontrado em auth.users', p_email;
  end if;
  insert into public.profiles (id, email, full_name, role)
  values (v_id, lower(p_email), p_full_name, 'admin');
  update auth.users
     set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"tt_role":"admin"}'::jsonb
   where id = v_id;
  perform audit.log_admin_action(null, 'first_admin_bootstrap', v_id, null, jsonb_build_object('email', lower(p_email)));
  return v_id;
end $$;

-- ---------------------------------------------------------------------------
-- Conta do próprio usuário
-- ---------------------------------------------------------------------------
create or replace function public.accept_terms(p_version text, p_user_agent text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (select 1 from public.profiles where id = auth.uid()) then
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  if p_version is null or char_length(p_version) not between 1 and 20 then
    raise exception 'versão de termos inválida';
  end if;
  insert into public.terms_acceptances (user_id, terms_version, user_agent)
  values (auth.uid(), p_version, left(p_user_agent, 300));
  update public.profiles
     set terms_version = p_version, terms_accepted_at = now()
   where id = auth.uid();
end $$;

create or replace function public.set_my_locale(p_locale text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if p_locale not in ('pt-BR', 'en') then raise exception 'idioma inválido'; end if;
  update public.profiles set locale = p_locale where id = auth.uid();
end $$;

-- ---------------------------------------------------------------------------
-- Conversas
-- ---------------------------------------------------------------------------
create or replace function public.start_direct_conversation(p_other uuid)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
  v_key text;
  v_id uuid;
begin
  if v_me is null or not public.terms_ok() then
    raise exception 'acesso não autorizado' using errcode = '42501';
  end if;
  if p_other is null or p_other = v_me then
    raise exception 'destinatário inválido';
  end if;
  if not exists (select 1 from public.profiles where id = p_other) then
    raise exception 'destinatário inexistente';
  end if;

  v_key := least(v_me::text, p_other::text) || ':' || greatest(v_me::text, p_other::text);
  select id into v_id from public.conversations where direct_key = v_key;
  if v_id is not null then
    if not public.is_member(v_id) then
      raise exception 'acesso não autorizado' using errcode = '42501';
    end if;
    return v_id;
  end if;

  -- Convidado só inicia conversa com permissão (RF-007, RF-008).
  if public.is_guest() and not public.guest_flag('start_direct') then
    raise exception 'convidado sem permissão para iniciar conversas' using errcode = '42501';
  end if;

  insert into public.conversations (type, direct_key, created_by)
  values ('direct', v_key, v_me) returning id into v_id;
  insert into public.conversation_members (conversation_id, user_id, added_by)
  values (v_id, v_me, v_me), (v_id, p_other, v_me);
  return v_id;
end $$;

-- Grupos e canais: criação exclusiva do Administrador (RF-010, RF-011, RN-006).
create or replace function public.create_collective_conversation(
  p_type public.conversation_type, p_name text, p_description text, p_member_ids uuid[]
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare v_id uuid;
begin
  if not public.is_admin() then
    raise exception 'apenas Administradores criam grupos e canais' using errcode = '42501';
  end if;
  if p_type not in ('group', 'channel') then
    raise exception 'tipo inválido';
  end if;
  insert into public.conversations (type, name, description, created_by)
  values (p_type, btrim(p_name), nullif(btrim(coalesce(p_description, '')), ''), auth.uid())
  returning id into v_id;

  insert into public.conversation_members (conversation_id, user_id, added_by)
  select v_id, u, auth.uid()
  from (select auth.uid() as u union select unnest(coalesce(p_member_ids, '{}'))) s
  where exists (select 1 from public.profiles p where p.id = s.u)
  on conflict do nothing;

  perform audit.log_admin_action(auth.uid(), 'conversation_created', null, v_id::text,
    jsonb_build_object('type', p_type, 'name', p_name, 'members', coalesce(p_member_ids, '{}')));
  return v_id;
end $$;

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

create or replace function public.mark_conversation_read(p_conversation uuid)
returns void
language sql security definer set search_path = ''
as $$
  update public.conversation_members
     set last_read_at = clock_timestamp()
   where conversation_id = p_conversation and user_id = auth.uid()
$$;

-- Lista de conversas do usuário, com última mensagem visível e não lidas.
create or replace function public.list_my_conversations()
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
    where m.user_id = auth.uid()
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

-- Notificações internas (RF-015): mensagens recentes de outras pessoas.
create or replace function public.list_my_notifications(p_limit integer default 50)
returns table (
  message_id uuid,
  conversation_id uuid,
  conversation_type public.conversation_type,
  conversation_name text,
  sender_id uuid,
  sender_name text,
  body text,
  has_attachment boolean,
  created_at timestamptz,
  is_unread boolean
)
language sql stable security definer set search_path = ''
as $$
  select msg.id, c.id, c.type, c.name, s.id, s.full_name, msg.body,
         msg.attachment_path is not null, msg.created_at, msg.created_at > m.last_read_at
  from public.conversation_members m
  join public.conversations c on c.id = m.conversation_id
  join public.messages msg on msg.conversation_id = c.id
  join public.profiles s on s.id = msg.sender_id
  where m.user_id = auth.uid()
    and msg.sender_id <> auth.uid()
    and msg.deleted_at is null
    and msg.created_at > now() - interval '14 days'
    and public.can_see_message(c.id, msg.created_at)
  order by msg.created_at desc
  limit least(greatest(coalesce(p_limit, 50), 1), 200)
$$;

-- Apagar a própria mensagem (RF-014): some para os demais, fica na auditoria.
create or replace function public.delete_message(p_message uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare v_count int;
begin
  update public.messages
     set deleted_at = now(), body = null, attachment_path = null,
         attachment_name = null, attachment_size = null, attachment_mime = null
   where id = p_message and sender_id = auth.uid() and deleted_at is null;
  get diagnostics v_count = row_count;
  if v_count = 0 then
    raise exception 'mensagem não encontrada ou sem permissão' using errcode = '42501';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Administração
-- ---------------------------------------------------------------------------
create or replace function public.set_guest_permissions(
  p_user uuid, p_can_start_direct boolean, p_can_send_attachments boolean, p_can_view_prior_history boolean
) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'apenas Administradores' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles where id = p_user and role = 'guest') then
    raise exception 'usuário não é Convidado';
  end if;
  insert into public.guest_permissions as g (user_id, can_start_direct, can_send_attachments, can_view_prior_history, updated_at, updated_by)
  values (p_user, p_can_start_direct, p_can_send_attachments, p_can_view_prior_history, now(), auth.uid())
  on conflict (user_id) do update
    set can_start_direct = excluded.can_start_direct,
        can_send_attachments = excluded.can_send_attachments,
        can_view_prior_history = excluded.can_view_prior_history,
        updated_at = now(), updated_by = auth.uid();
  perform audit.log_admin_action(auth.uid(), 'guest_permissions_changed', p_user, null,
    jsonb_build_object('can_start_direct', p_can_start_direct,
                       'can_send_attachments', p_can_send_attachments,
                       'can_view_prior_history', p_can_view_prior_history));
end $$;

create or replace function public.admin_stats()
returns table (users integer, guests integer, conversations integer, messages_today integer)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'apenas Administradores' using errcode = '42501';
  end if;
  return query select
    (select count(*)::int from public.profiles),
    (select count(*)::int from public.profiles where role = 'guest'),
    (select count(*)::int from public.conversations),
    (select count(*)::int from public.messages where created_at >= date_trunc('day', now()));
end $$;

create or replace function public.admin_recent_actions(p_limit integer default 50)
returns table (id bigint, actor_id uuid, actor_name text, action text, target_user_id uuid, target_name text, target_id text, details jsonb, occurred_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'apenas Administradores' using errcode = '42501';
  end if;
  return query
    select a.id, a.actor_id, pa.full_name, a.action, a.target_user_id, pt.full_name, a.target_id, a.details, a.occurred_at
    from audit.admin_actions a
    left join public.profiles pa on pa.id = a.actor_id
    left join public.profiles pt on pt.id = a.target_user_id
    order by a.occurred_at desc, a.id desc
    limit least(greatest(coalesce(p_limit, 50), 1), 200);
end $$;

-- ---------------------------------------------------------------------------
-- Consulta de auditoria (RF-018, RNF-004). Cada chamada é registrada.
-- ---------------------------------------------------------------------------
create or replace function public.audit_search(
  p_conversation uuid default null,
  p_sender uuid default null,
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_query text default null,
  p_only_deleted boolean default false,
  p_limit integer default 100,
  p_offset integer default 0
) returns table (
  event_id bigint,
  message_id uuid,
  conversation_id uuid,
  conversation_type public.conversation_type,
  conversation_name text,
  sender_id uuid,
  sender_name text,
  sender_email text,
  body text,
  attachment_name text,
  attachment_size integer,
  attachment_mime text,
  has_attachment boolean,
  message_created_at timestamptz,
  deleted_at timestamptz,
  hash text
)
language plpgsql security definer set search_path = ''
as $$
declare
  v_limit int := least(greatest(coalesce(p_limit, 100), 1), 500);
  v_count int;
begin
  if not public.is_admin() then
    raise exception 'apenas Administradores consultam a auditoria' using errcode = '42501';
  end if;

  return query
    with created as (
      select e.* from audit.message_events e
      where e.event = 'created'
        and (p_conversation is null or e.conversation_id = p_conversation)
        and (p_sender is null or e.sender_id = p_sender)
        and (p_from is null or e.message_created_at >= p_from)
        and (p_to is null or e.message_created_at < p_to)
        and (p_query is null or p_query = '' or e.body ilike '%' || replace(replace(p_query, '%', '\%'), '_', '\_') || '%'
             or e.attachment_name ilike '%' || replace(replace(p_query, '%', '\%'), '_', '\_') || '%')
    )
    select c.id, c.message_id, c.conversation_id, c.conversation_type,
           coalesce(c.conversation_name, (
             select string_agg(p.full_name, ' · ' order by p.full_name)
             from public.conversation_members m join public.profiles p on p.id = m.user_id
             where m.conversation_id = c.conversation_id)),
           c.sender_id, c.sender_name, c.sender_email, c.body,
           c.attachment_name, c.attachment_size, c.attachment_mime, c.attachment_path is not null,
           c.message_created_at, d.occurred_at, c.hash
    from created c
    left join lateral (
      select de.occurred_at from audit.message_events de
      where de.message_id = c.message_id and de.event = 'deleted'
      limit 1
    ) d on true
    where not coalesce(p_only_deleted, false) or d.occurred_at is not null
    order by c.message_created_at desc, c.id desc
    limit v_limit offset greatest(coalesce(p_offset, 0), 0);

  get diagnostics v_count = row_count;
  perform audit.log_access('search', jsonb_strip_nulls(jsonb_build_object(
    'conversation', p_conversation, 'sender', p_sender, 'from', p_from, 'to', p_to,
    'query', nullif(p_query, ''), 'only_deleted', p_only_deleted, 'limit', v_limit, 'offset', p_offset
  )), v_count);
end $$;

-- Lista de conversas para o filtro da auditoria (inclui conversas 1:1).
create or replace function public.audit_list_conversations()
returns table (id uuid, type public.conversation_type, name text)
language plpgsql security definer set search_path = ''
as $$
declare v_count int;
begin
  if not public.is_admin() then
    raise exception 'apenas Administradores' using errcode = '42501';
  end if;
  return query
    select c.id, c.type, coalesce(c.name, (
      select string_agg(p.full_name, ' · ' order by p.full_name)
      from public.conversation_members m join public.profiles p on p.id = m.user_id
      where m.conversation_id = c.id))
    from public.conversations c
    order by c.type, 3;
  get diagnostics v_count = row_count;
  perform audit.log_access('list_conversations', '{}'::jsonb, v_count);
end $$;

create or replace function public.audit_access_log(p_limit integer default 100)
returns table (id bigint, admin_id uuid, admin_email text, action text, filters jsonb, result_count integer, accessed_at timestamptz)
language plpgsql security definer set search_path = ''
as $$
declare v_count int;
begin
  if not public.is_admin() then
    raise exception 'apenas Administradores' using errcode = '42501';
  end if;
  return query
    select l.id, l.admin_id, l.admin_email, l.action, l.filters, l.result_count, l.accessed_at
    from audit.access_log l
    order by l.accessed_at desc, l.id desc
    limit least(greatest(coalesce(p_limit, 100), 1), 500);
  get diagnostics v_count = row_count;
  perform audit.log_access('view_access_log', '{}'::jsonb, v_count);
end $$;

-- Usado pela rota do servidor para gerar link temporário de um anexo
-- auditado (inclusive de mensagem apagada). O acesso é registrado.
create or replace function public.audit_attachment_path(p_event_id bigint)
returns text
language plpgsql security definer set search_path = ''
as $$
declare v_path text;
begin
  if not public.is_admin() then
    raise exception 'apenas Administradores' using errcode = '42501';
  end if;
  select attachment_path into v_path from audit.message_events where id = p_event_id;
  perform audit.log_access('view_attachment', jsonb_build_object('event_id', p_event_id), case when v_path is null then 0 else 1 end);
  return v_path;
end $$;

-- Verificação da cadeia de hashes (integridade da auditoria).
create or replace function public.audit_verify_integrity()
returns table (ok boolean, checked bigint, first_invalid_seq bigint)
language plpgsql security definer set search_path = ''
as $$
declare
  r audit.message_events;
  v_prev text := null;
  v_checked bigint := 0;
begin
  if not public.is_admin() then
    raise exception 'apenas Administradores' using errcode = '42501';
  end if;
  for r in select * from audit.message_events order by seq loop
    v_checked := v_checked + 1;
    if r.seq <> v_checked
       or r.prev_hash is distinct from v_prev
       or r.hash <> audit.event_digest(r) then
      perform audit.log_access('verify_integrity', '{}'::jsonb, 0);
      return query select false, v_checked, r.seq;
      return;
    end if;
    v_prev := r.hash;
  end loop;
  perform audit.log_access('verify_integrity', '{}'::jsonb, v_checked::int);
  return query select true, v_checked, null::bigint;
end $$;

-- ---------------------------------------------------------------------------
-- Privilégios: nada para anon; RPCs de cliente para authenticated;
-- funções de servidor somente para service_role.
-- ---------------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon;

grant execute on function
  public.my_role(), public.is_admin(), public.is_guest(), public.terms_ok(),
  public.guest_flag(text), public.is_member(uuid), public.conversation_kind(uuid),
  public.can_see_message(uuid, timestamptz), public.can_see_profile(uuid),
  public.accept_terms(text, text), public.set_my_locale(text),
  public.start_direct_conversation(uuid),
  public.create_collective_conversation(public.conversation_type, text, text, uuid[]),
  public.set_conversation_members(uuid, uuid[], uuid[]),
  public.mark_conversation_read(uuid), public.list_my_conversations(),
  public.list_my_notifications(integer), public.delete_message(uuid),
  public.set_guest_permissions(uuid, boolean, boolean, boolean),
  public.admin_stats(), public.admin_recent_actions(integer),
  public.audit_search(uuid, uuid, timestamptz, timestamptz, text, boolean, integer, integer),
  public.audit_list_conversations(), public.audit_access_log(integer),
  public.audit_attachment_path(bigint), public.audit_verify_integrity()
to authenticated;

revoke execute on function public.grant_password_change(uuid, uuid) from authenticated;
grant execute on function public.grant_password_change(uuid, uuid) to service_role;
revoke execute on function public.bootstrap_first_admin(text, text) from authenticated, service_role;
revoke execute on function public.handle_new_auth_user(), public.guard_password_change() from authenticated;
