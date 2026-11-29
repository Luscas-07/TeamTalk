-- Public execution on newly added SECURITY DEFINER attachment helpers is not intended.
-- Only authenticated users need these functions for Storage RLS policies.
REVOKE EXECUTE ON FUNCTION public.can_upload_attachment(text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.can_read_attachment(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_upload_attachment(text), public.can_read_attachment(text) TO authenticated;
