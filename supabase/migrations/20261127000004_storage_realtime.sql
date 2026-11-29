-- =============================================================================
-- TeamTalk — 0004: anexos (Supabase Storage) e Realtime
-- RF-013 (15 MB por arquivo, PD-09), RNF-002, RNF-008
-- Tipos de arquivo permitidos e local definitivo de armazenamento seguem EM
-- ABERTO (PD-09): o bucket não restringe MIME até a decisão do PO/Tech Lead.
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit)
values ('attachments', 'attachments', false, 15728640)
on conflict (id) do update set public = false, file_size_limit = 15728640;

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

-- Leitura: só participantes que enxergam a mensagem, e só se não apagada.
-- Anexos de mensagens apagadas ficam acessíveis apenas pela auditoria.
create or replace function public.can_read_attachment(p_name text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.messages m
    where m.attachment_path = p_name
      and m.deleted_at is null
      and public.can_see_message(m.conversation_id, m.created_at)
  )
$$;

grant execute on function public.can_upload_attachment(text), public.can_read_attachment(text) to authenticated;

create policy tt_attachments_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'attachments' and public.can_upload_attachment(name));

create policy tt_attachments_select on storage.objects
  for select to authenticated
  using (bucket_id = 'attachments' and public.can_read_attachment(name));

-- Sem UPDATE/DELETE: anexos auditados não podem ser substituídos nem removidos
-- pelos usuários (RNF-005).

-- Realtime (postgres_changes respeita RLS de SELECT).
alter publication supabase_realtime add table public.messages;
alter publication supabase_realtime add table public.conversation_members;
