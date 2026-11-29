-- TeamTalk: deactivate/reactivate users while retaining chat/audit history.
-- Hard delete is only possible for inactive non-admin TEST users with no
-- business history and only after a one-minute server-only grant.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS deactivated_at timestamptz;
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS deactivated_by uuid REFERENCES public.profiles(id);

COMMENT ON COLUMN public.profiles.is_active IS
  'False revokes TeamTalk access, even while an existing Auth JWT is valid.';

CREATE OR REPLACE FUNCTION public.active_session()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT coalesce((SELECT p.is_active FROM public.profiles p
                   WHERE p.id = auth.uid()), false)
$$;
REVOKE ALL ON FUNCTION public.active_session() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.active_session() TO authenticated;

CREATE OR REPLACE FUNCTION public.my_role()
RETURNS public.user_role LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT p.role FROM public.profiles p
  WHERE p.id = auth.uid() AND p.is_active
$$;

CREATE OR REPLACE FUNCTION public.password_ready()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT coalesce((SELECT p.is_active AND NOT p.password_change_required
                   FROM public.profiles p WHERE p.id = auth.uid()), false)
$$;

-- Active admins can inspect inactive staff; normal users see themselves and
-- active colleagues only. Keeping self visible permits the disabled screen.
CREATE OR REPLACE FUNCTION public.can_see_profile(p_profile uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT p_profile = auth.uid() OR public.is_admin() OR (
    public.password_ready()
    AND EXISTS (SELECT 1 FROM public.profiles p
                WHERE p.id = p_profile AND p.is_active)
    AND (
      public.my_role() = 'collaborator'
      OR (public.is_guest() AND public.guest_flag('start_direct'))
      OR EXISTS (
        SELECT 1 FROM public.conversation_members a
        JOIN public.conversation_members b ON b.conversation_id = a.conversation_id
        WHERE a.user_id = auth.uid() AND b.user_id = p_profile
      )
    )
  )
$$;

-- Inactive users cannot rotate passwords, accept terms, use notifications,
-- list contacts or bypass chat policies with cached sessions.
CREATE OR REPLACE FUNCTION public.grant_initial_password_change()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE v_user uuid := auth.uid();
BEGIN
  IF v_user IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = v_user AND p.is_active AND p.password_change_required
      AND p.role IN ('collaborator','guest')
  ) THEN
    RAISE EXCEPTION 'troca inicial não autorizada' USING errcode='42501';
  END IF;
  INSERT INTO public.password_change_grants (user_id, granted_by, expires_at)
  VALUES (v_user, v_user, now() + interval '60 seconds')
  ON CONFLICT (user_id) DO UPDATE
    SET granted_by=EXCLUDED.granted_by, expires_at=EXCLUDED.expires_at;
END
$$;

CREATE OR REPLACE FUNCTION public.accept_terms(
  p_version text, p_user_agent text DEFAULT null
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NOT public.active_session() THEN
    RAISE EXCEPTION 'usuário desativado' USING errcode='42501';
  END IF;
  IF p_version IS NULL OR char_length(p_version) NOT BETWEEN 1 AND 20 THEN
    RAISE EXCEPTION 'versão de termos inválida';
  END IF;
  INSERT INTO public.terms_acceptances(user_id, terms_version, user_agent)
  VALUES (auth.uid(), p_version, left(p_user_agent, 300));
  UPDATE public.profiles
    SET terms_version=p_version, terms_accepted_at=now()
    WHERE id=auth.uid();
END
$$;

-- Service-only management action. Never expose it to authenticated users.
CREATE OR REPLACE FUNCTION public.set_user_active(
  p_admin uuid, p_user uuid, p_active boolean
)
RETURNS public.profiles LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE v_target public.profiles%rowtype;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles
                 WHERE id=p_admin AND role='admin' AND is_active) THEN
    RAISE EXCEPTION 'apenas Administrador ativo pode gerenciar contas'
      USING errcode='42501';
  END IF;
  SELECT * INTO v_target FROM public.profiles WHERE id=p_user FOR UPDATE;
  IF NOT FOUND OR v_target.role='admin' OR p_user=p_admin OR p_active IS NULL THEN
    RAISE EXCEPTION 'usuário não pode ser desativado/reativado'
      USING errcode='42501';
  END IF;
  IF v_target.is_active IS DISTINCT FROM p_active THEN
    UPDATE public.profiles SET
      is_active=p_active,
      deactivated_at=CASE WHEN p_active THEN NULL ELSE now() END,
      deactivated_by=CASE WHEN p_active THEN NULL ELSE p_admin END
    WHERE id=p_user RETURNING * INTO v_target;
    PERFORM audit.log_admin_action(
      p_admin,
      CASE WHEN p_active THEN 'user_reactivated' ELSE 'user_deactivated' END,
      p_user, null,
      jsonb_build_object('email',v_target.email,'role',v_target.role)
    );
  END IF;
  RETURN v_target;
END
$$;
REVOKE ALL ON FUNCTION public.set_user_active(uuid,uuid,boolean)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_user_active(uuid,uuid,boolean)
  TO service_role;

-- Protected grant authorizes exactly one attempt to delete an inactive
-- account without substantive message, membership or legal history.
CREATE TABLE public.test_user_deletion_grants (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  granted_by uuid NOT NULL REFERENCES public.profiles(id),
  expires_at timestamptz NOT NULL
);
ALTER TABLE public.test_user_deletion_grants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.test_user_deletion_grants FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.test_user_can_be_deleted(p_user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS(
    SELECT 1 FROM public.profiles p
    WHERE p.id=p_user AND p.role IN ('collaborator','guest')
      AND NOT p.is_active
      AND NOT EXISTS(SELECT 1 FROM public.messages WHERE sender_id=p_user)
      AND NOT EXISTS(SELECT 1 FROM audit.message_events WHERE sender_id=p_user)
      AND NOT EXISTS(SELECT 1 FROM public.terms_acceptances WHERE user_id=p_user)
      AND NOT EXISTS(SELECT 1 FROM public.conversation_members
                     WHERE user_id=p_user OR added_by=p_user)
      AND NOT EXISTS(SELECT 1 FROM public.conversations WHERE created_by=p_user)
      AND NOT EXISTS(SELECT 1 FROM public.profiles
                     WHERE created_by=p_user OR deactivated_by=p_user)
      AND NOT EXISTS(SELECT 1 FROM public.guest_permissions
                     WHERE updated_by=p_user)
      AND NOT EXISTS(SELECT 1 FROM public.password_change_grants
                     WHERE granted_by=p_user AND user_id<>p_user)
      AND NOT EXISTS(SELECT 1 FROM audit.access_log WHERE admin_id=p_user)
      AND NOT EXISTS(SELECT 1 FROM audit.admin_actions
                     WHERE actor_id=p_user
                     AND action NOT IN ('first_password_changed'))
      AND NOT EXISTS(SELECT 1 FROM storage.objects so
                     WHERE so.owner=p_user
                        OR (to_jsonb(so)->>'owner_id')=p_user::text)
  )
$$;
REVOKE ALL ON FUNCTION public.test_user_can_be_deleted(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.test_user_can_be_deleted(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.grant_test_user_deletion(
  p_admin uuid, p_user uuid
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles
                 WHERE id=p_admin AND role='admin' AND is_active) THEN
    RAISE EXCEPTION 'apenas Administrador ativo pode excluir contas de teste'
      USING errcode='42501';
  END IF;
  IF NOT public.test_user_can_be_deleted(p_user) THEN
    RAISE EXCEPTION 'conta não elegível: desative e verifique histórico, termos e vínculos'
      USING errcode='23514';
  END IF;
  INSERT INTO public.test_user_deletion_grants(user_id,granted_by,expires_at)
  VALUES(p_user,p_admin,now()+interval '60 seconds')
  ON CONFLICT (user_id) DO UPDATE
    SET granted_by=EXCLUDED.granted_by, expires_at=EXCLUDED.expires_at;
END
$$;
REVOKE ALL ON FUNCTION public.grant_test_user_deletion(uuid,uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.grant_test_user_deletion(uuid,uuid)
  TO service_role;

CREATE OR REPLACE FUNCTION public.guard_test_profile_delete()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE v_grant public.test_user_deletion_grants%rowtype;
BEGIN
  IF NOT public.test_user_can_be_deleted(OLD.id) THEN
    RAISE EXCEPTION 'exclusão bloqueada: conta com dados ou histórico'
      USING errcode='23514';
  END IF;
  DELETE FROM public.test_user_deletion_grants
   WHERE user_id=OLD.id AND expires_at>now()
   RETURNING * INTO v_grant;
  IF NOT FOUND OR v_grant.granted_by IS NULL THEN
    RAISE EXCEPTION 'exclusão permitida somente pelo fluxo administrativo TeamTalk'
      USING errcode='42501';
  END IF;
  PERFORM audit.log_admin_action(
    v_grant.granted_by, 'test_user_deleted', OLD.id, NULL,
    jsonb_build_object('email',OLD.email,'role',OLD.role)
  );
  RETURN OLD;
END
$$;
REVOKE ALL ON FUNCTION public.guard_test_profile_delete()
  FROM PUBLIC, anon, authenticated;

-- Cascading from auth.users invokes the guarded delete of profiles atomically.
-- A direct DELETE in Auth without an administrative grant continues to fail.
ALTER TABLE public.profiles DROP CONSTRAINT profiles_id_fkey;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_id_fkey
  FOREIGN KEY(id) REFERENCES auth.users(id) ON DELETE CASCADE;
CREATE TRIGGER teamtalk_test_user_delete_guard
BEFORE DELETE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.guard_test_profile_delete();

-- Existing functions using SECURITY DEFINER bypass RLS and must explicitly
-- respect is_active, including the inbox and contact-selection paths.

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
  if not exists (select 1 from public.profiles where id = p_other and is_active) then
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
  where m.user_id = auth.uid() AND public.password_ready()
    and msg.sender_id <> auth.uid()
    and msg.deleted_at is null
    and msg.created_at > now() - interval '14 days'
    and public.can_see_message(c.id, msg.created_at)
  order by msg.created_at desc
  limit least(greatest(coalesce(p_limit, 50), 1), 200)
$$;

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
  where exists (select 1 from public.profiles p where p.id = s.u AND p.is_active)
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
  where exists (select 1 from public.profiles p where p.id = u AND p.is_active)
  on conflict do nothing;

  delete from public.conversation_members
   where conversation_id = p_conversation
     and user_id = any(coalesce(p_remove, '{}'));

  perform audit.log_admin_action(auth.uid(), 'members_changed', null, p_conversation::text,
    jsonb_build_object('added', coalesce(p_add, '{}'), 'removed', coalesce(p_remove, '{}')));
end $$;
