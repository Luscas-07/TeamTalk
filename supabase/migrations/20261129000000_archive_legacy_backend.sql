-- Archive the superseded, empty Issue #10 backend before importing the MVP schema.
-- Keeps all prior tables, policies, indexes and constraints available for rollback.
-- This script refuses to proceed if the old application contains data.
DO $archive$
DECLARE
  v_rows bigint;
BEGIN
  SELECT
    (SELECT count(*) FROM public.organizations) +
    (SELECT count(*) FROM public.departments) +
    (SELECT count(*) FROM public.profiles) +
    (SELECT count(*) FROM public.conversations) +
    (SELECT count(*) FROM public.conversation_participants) +
    (SELECT count(*) FROM public.messages)
  INTO v_rows;
  IF v_rows <> 0 THEN
    RAISE EXCEPTION 'Legacy application tables are not empty (% rows). Aborting archive to prevent data loss.', v_rows;
  END IF;
END
$archive$;

CREATE SCHEMA IF NOT EXISTS teamtalk_legacy_202611;
REVOKE ALL ON SCHEMA teamtalk_legacy_202611 FROM PUBLIC, anon, authenticated;

ALTER TABLE public.organizations SET SCHEMA teamtalk_legacy_202611;
ALTER TABLE public.departments SET SCHEMA teamtalk_legacy_202611;
ALTER TABLE public.profiles SET SCHEMA teamtalk_legacy_202611;
ALTER TABLE public.conversations SET SCHEMA teamtalk_legacy_202611;
ALTER TABLE public.conversation_participants SET SCHEMA teamtalk_legacy_202611;
ALTER TABLE public.messages SET SCHEMA teamtalk_legacy_202611;

-- Previous RPCs are retired. Deny execution from both anon and authenticated.
REVOKE ALL ON FUNCTION public.create_direct_conversation(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;

COMMENT ON SCHEMA teamtalk_legacy_202611 IS
  'Archived empty initial TeamTalk backend; retain until the team approves its removal.';
