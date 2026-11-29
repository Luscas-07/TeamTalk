-- TeamTalk: inspect one deleted message through an auditable, administrator-only RPC.
-- Never put the original body back in public.messages or a normal chat response.
CREATE OR REPLACE FUNCTION public.audit_deleted_message(p_message uuid)
RETURNS TABLE (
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
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $audit_deleted$
DECLARE v_count integer;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'apenas Administradores consultam mensagens apagadas'
      USING errcode = '42501';
  END IF;
  IF p_message IS NULL THEN
    RAISE EXCEPTION 'identificador obrigatório' USING errcode = '22023';
  END IF;

  RETURN QUERY
    SELECT
      e.id, e.message_id, e.conversation_id, e.conversation_type,
      coalesce(e.conversation_name, (
        SELECT string_agg(p.full_name, ' · ' ORDER BY p.full_name)
        FROM public.conversation_members m
        JOIN public.profiles p ON p.id = m.user_id
        WHERE m.conversation_id = e.conversation_id
      )),
      e.sender_id, e.sender_name, e.sender_email, e.body,
      e.attachment_name, e.attachment_size, e.attachment_mime,
      e.attachment_path IS NOT NULL,
      e.message_created_at, d.occurred_at, e.hash
    FROM audit.message_events e
    JOIN LATERAL (
      SELECT de.occurred_at
      FROM audit.message_events de
      WHERE de.message_id = e.message_id AND de.event = 'deleted'
      ORDER BY de.occurred_at ASC
      LIMIT 1
    ) d ON true
    WHERE e.event = 'created' AND e.message_id = p_message
    ORDER BY e.id ASC
    LIMIT 1;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  PERFORM audit.log_access(
    'view_deleted_message',
    jsonb_build_object('message_id',p_message),v_count
  );
END
$audit_deleted$;
REVOKE ALL ON FUNCTION public.audit_deleted_message(uuid)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.audit_deleted_message(uuid) TO authenticated;
