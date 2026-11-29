-- Compatibility bridge for deployments with the empty pre-MVP Issue #10 schema.
-- On clean databases this intentionally does nothing. Never delete legacy tables.
DO $archive$
DECLARE
  v_rows bigint;
BEGIN
  IF to_regclass('public.organizations') IS NULL THEN
    RETURN;
  END IF;
  SELECT (SELECT count(*) FROM public.organizations)
    + (SELECT count(*) FROM public.departments)
    + (SELECT count(*) FROM public.profiles)
    + (SELECT count(*) FROM public.conversations)
    + (SELECT count(*) FROM public.conversation_participants)
    + (SELECT count(*) FROM public.messages)
  INTO v_rows;
  IF v_rows <> 0 THEN
    RAISE EXCEPTION 'Legacy TeamTalk tables contain % rows; migration requires data migration first', v_rows;
  END IF;
  EXECUTE 'CREATE SCHEMA IF NOT EXISTS teamtalk_legacy_202611';
  EXECUTE 'REVOKE ALL ON SCHEMA teamtalk_legacy_202611 FROM PUBLIC, anon, authenticated';
  EXECUTE 'ALTER TABLE public.organizations SET SCHEMA teamtalk_legacy_202611';
  EXECUTE 'ALTER TABLE public.departments SET SCHEMA teamtalk_legacy_202611';
  EXECUTE 'ALTER TABLE public.profiles SET SCHEMA teamtalk_legacy_202611';
  EXECUTE 'ALTER TABLE public.conversations SET SCHEMA teamtalk_legacy_202611';
  EXECUTE 'ALTER TABLE public.conversation_participants SET SCHEMA teamtalk_legacy_202611';
  EXECUTE 'ALTER TABLE public.messages SET SCHEMA teamtalk_legacy_202611';
  IF to_regprocedure('public.create_direct_conversation(uuid)') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.create_direct_conversation(uuid) FROM PUBLIC, anon, authenticated';
  END IF;
  IF to_regprocedure('public.rls_auto_enable()') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated';
  END IF;
END
$archive$;
