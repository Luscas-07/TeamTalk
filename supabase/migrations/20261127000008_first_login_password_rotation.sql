-- TeamTalk: Administrator issues a temporary password; collaborator/guest must
-- replace it at first login before conversation access. Supersedes RN-002/RF-004
-- only for first login. Later resets still require administrator authorization.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS password_change_required boolean NOT NULL DEFAULT false;

-- Existing collaborators that never accepted Terms were issued initial credentials.
UPDATE public.profiles
SET password_change_required = true
WHERE role IN ('collaborator','guest')
  AND created_by IS NOT NULL
  AND terms_accepted_at IS NULL;

CREATE OR REPLACE FUNCTION public.require_initial_password_rotation()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NEW.role IN ('collaborator', 'guest') AND NEW.created_by IS NOT NULL THEN
    NEW.password_change_required := true;
  END IF;
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION public.require_initial_password_rotation() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER teamtalk_initial_password_required
BEFORE INSERT ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.require_initial_password_rotation();

CREATE OR REPLACE FUNCTION public.password_ready()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT coalesce((SELECT NOT p.password_change_required
                     FROM public.profiles p WHERE p.id = auth.uid()), false)
$$;
REVOKE ALL ON FUNCTION public.password_ready() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.password_ready() TO authenticated;

-- Only the currently authenticated owner of a pending initial password can
-- create a one-time grant; the administrative reset path remains separate.
CREATE OR REPLACE FUNCTION public.grant_initial_password_change()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE v_user uuid := auth.uid();
BEGIN
  IF v_user IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = v_user AND p.password_change_required
      AND p.role IN ('collaborator','guest')
  ) THEN
    RAISE EXCEPTION 'troca inicial não autorizada' USING errcode = '42501';
  END IF;
  INSERT INTO public.password_change_grants (user_id, granted_by, expires_at)
  VALUES (v_user, v_user, now() + interval '60 seconds')
  ON CONFLICT (user_id) DO UPDATE
    SET granted_by = EXCLUDED.granted_by, expires_at = EXCLUDED.expires_at;
END
$$;
REVOKE ALL ON FUNCTION public.grant_initial_password_change() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.grant_initial_password_change() TO authenticated;

-- Keep single-use authorization on auth.users.encrypted_password. When Admin
-- changes a user's password, require rotation again; a completed self-rotation
-- clears the flag atomically with the password change.
CREATE OR REPLACE FUNCTION public.guard_password_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE v_grant public.password_change_grants;
BEGIN
  IF NEW.encrypted_password IS DISTINCT FROM OLD.encrypted_password
     AND coalesce(OLD.encrypted_password, '') <> ''
     AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = NEW.id) THEN
    DELETE FROM public.password_change_grants g
      WHERE g.user_id = NEW.id AND g.expires_at > now()
      RETURNING * INTO v_grant;
    IF v_grant.user_id IS NULL THEN
      RAISE EXCEPTION 'troca de senha não autorizada' USING errcode = '42501';
    END IF;
    UPDATE public.profiles p
      SET password_change_required = (v_grant.granted_by IS DISTINCT FROM NEW.id)
      WHERE p.id = NEW.id;
    PERFORM audit.log_admin_action(
      v_grant.granted_by,
      CASE WHEN v_grant.granted_by = NEW.id THEN 'first_password_changed'
           ELSE 'password_changed' END,
      NEW.id, NULL, '{}'::jsonb
    );
  END IF;
  RETURN NEW;
END
$$;

-- Defense in depth: even direct PostgREST/RPC calls cannot bypass first login.
CREATE OR REPLACE FUNCTION public.terms_ok()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT public.password_ready() AND EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.id = auth.uid()
      AND (p.role = 'admin' OR p.terms_accepted_at IS NOT NULL)
  )
$$;

CREATE OR REPLACE FUNCTION public.is_member(p_conversation uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT public.password_ready() AND EXISTS (
    SELECT 1 FROM public.conversation_members m
    WHERE m.conversation_id = p_conversation AND m.user_id = auth.uid()
  )
$$;

CREATE OR REPLACE FUNCTION public.can_see_message(
 p_conversation uuid, p_created_at timestamptz
)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT public.password_ready() AND EXISTS (
    SELECT 1 FROM public.conversation_members m
    JOIN public.profiles p ON p.id = m.user_id
    WHERE m.conversation_id = p_conversation AND m.user_id = auth.uid()
      AND (p.role <> 'guest' OR p_created_at >= m.joined_at
           OR public.guest_flag('prior_history'))
  )
$$;

CREATE OR REPLACE FUNCTION public.can_see_profile(p_profile uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT p_profile = auth.uid() OR (
    public.password_ready() AND (
      public.my_role() IN ('admin', 'collaborator')
      OR (public.is_guest() AND public.guest_flag('start_direct'))
      OR EXISTS (
        SELECT 1 FROM public.conversation_members a
        JOIN public.conversation_members b ON b.conversation_id = a.conversation_id
        WHERE a.user_id = auth.uid() AND b.user_id = p_profile
      )
    )
  )
$$;

-- SECURITY DEFINER listing bypasses table RLS: require password rotation here.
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

-- NOTE: New auth accounts are provisioned through the existing trigger/RPC;
-- the BEFORE INSERT trigger above sets the flag for each future user.
