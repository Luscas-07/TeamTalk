-- Bloqueia a exclusão de mensagens por contas desativadas que ainda possuam JWT válido.
-- A função continua auditando a exclusão pelo trigger existente de public.messages.
create or replace function public.delete_message(p_message uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare v_count int;
begin
  if not public.password_ready() or not public.terms_ok() then
    raise exception 'conta sem acesso autorizado' using errcode = '42501';
  end if;

  update public.messages
     set deleted_at = now(), body = null, attachment_path = null,
         attachment_name = null, attachment_size = null, attachment_mime = null
   where id = p_message and sender_id = auth.uid() and deleted_at is null;
  get diagnostics v_count = row_count;
  if v_count = 0 then
    raise exception 'mensagem não encontrada ou sem permissão' using errcode = '42501';
  end if;
end $$;

revoke all on function public.delete_message(uuid) from public, anon;
grant execute on function public.delete_message(uuid) to authenticated;
