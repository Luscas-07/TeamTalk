-- TeamTalk: ensure that an Auth user created through the admin API has
-- the corresponding application profile even when Auth writes app_metadata
-- after the auth.users INSERT trigger has already run.
-- This server-only RPC is idempotent and intentionally unavailable to end users.
create or replace function public.provision_teamtalk_profile(p_user uuid)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_auth auth.users%rowtype;
  v_role public.user_role;
  v_creator uuid;
  v_name text;
  v_locale text;
  v_profile public.profiles%rowtype;
  v_created integer;
begin
  select * into v_auth from auth.users where id = p_user;
  if not found then
    raise exception 'usuário Auth não encontrado' using errcode = 'P0002';
  end if;

  -- Only Admin API-provisioned users carry both trusted app_metadata values.
  if not (coalesce(v_auth.raw_app_meta_data, '{}'::jsonb) ? 'tt_role')
     or nullif(v_auth.raw_app_meta_data ->> 'tt_created_by', '') is null then
    raise exception 'usuário não foi cadastrado pelo Administrador TeamTalk'
      using errcode = '42501';
  end if;

  v_role := (v_auth.raw_app_meta_data ->> 'tt_role')::public.user_role;
  v_creator := (v_auth.raw_app_meta_data ->> 'tt_created_by')::uuid;

  if not exists (
    select 1 from public.profiles p
    where p.id = v_creator and p.role = 'admin'
  ) then
    raise exception 'cadastrador não é Administrador do TeamTalk'
      using errcode = '42501';
  end if;

  v_name := coalesce(
    nullif(btrim(v_auth.raw_user_meta_data ->> 'full_name'), ''),
    split_part(v_auth.email, '@', 1)
  );
  v_locale := coalesce(nullif(v_auth.raw_user_meta_data ->> 'locale', ''), 'pt-BR');

  insert into public.profiles (id, email, full_name, role, locale, created_by)
  values (v_auth.id, lower(v_auth.email), v_name, v_role, v_locale, v_creator)
  on conflict (id) do nothing;
  get diagnostics v_created = row_count;

  select * into v_profile from public.profiles where id = v_auth.id;
  if v_profile.role is distinct from v_role
     or v_profile.created_by is distinct from v_creator then
    raise exception 'perfil existente não corresponde ao cadastro administrativo'
      using errcode = '42501';
  end if;

  if v_created = 1 then
    if v_role = 'guest' then
      insert into public.guest_permissions (
        user_id, can_start_direct, can_send_attachments, can_view_prior_history, updated_by
      )
      values (
        v_auth.id,
        coalesce((v_auth.raw_app_meta_data -> 'tt_guest' ->> 'can_start_direct')::boolean, false),
        coalesce((v_auth.raw_app_meta_data -> 'tt_guest' ->> 'can_send_attachments')::boolean, false),
        coalesce((v_auth.raw_app_meta_data -> 'tt_guest' ->> 'can_view_prior_history')::boolean, false),
        v_creator
      )
      on conflict (user_id) do nothing;
    end if;
    perform audit.log_admin_action(
      v_creator, 'user_created', v_auth.id, null,
      jsonb_build_object('role', v_role, 'email', lower(v_auth.email))
    );
  end if;
  return v_profile;
end
$$;

revoke all on function public.provision_teamtalk_profile(uuid)
  from public, anon, authenticated;
grant execute on function public.provision_teamtalk_profile(uuid)
  to service_role;
