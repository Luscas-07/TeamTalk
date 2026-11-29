-- Supabase Auth may persist app_metadata after its initial INSERT.
-- Provision profiles as soon as the server-controlled metadata is updated.
-- The provisioner is idempotent and validates the creator's admin status.
create or replace function public.handle_teamtalk_auth_metadata_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.raw_app_meta_data ? 'tt_role'
     and new.raw_app_meta_data ? 'tt_created_by'
     and not exists (
       select 1 from public.profiles p where p.id = new.id
     ) then
    perform public.provision_teamtalk_profile(new.id);
  end if;
  return new;
end
$$;

revoke execute on function public.handle_teamtalk_auth_metadata_update()
  from public, anon, authenticated;

create trigger on_auth_user_teamtalk_metadata_updated
after update of raw_app_meta_data on auth.users
for each row
when (
  old.raw_app_meta_data is distinct from new.raw_app_meta_data
  and new.raw_app_meta_data ? 'tt_role'
  and new.raw_app_meta_data ? 'tt_created_by'
)
execute function public.handle_teamtalk_auth_metadata_update();
