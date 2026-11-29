-- =============================================================================
-- Testes de autorização (RLS/RPC) e de integridade da auditoria do TeamTalk.
-- Executa em PostgreSQL descartável com o stub do Supabase (00_supabase_stub).
-- Qualquer falha interrompe o script (ON_ERROR_STOP) com a mensagem do caso.
-- =============================================================================
\set ON_ERROR_STOP on
set client_min_messages = warning;

create schema test;
grant usage on schema test to public;
create table test.ids (name text primary key, id uuid);
grant all on test.ids to public;
create table test.results (n serial, label text);
grant all on test.results, test.results_n_seq to public;

create function test.id(p text) returns uuid language sql stable as $$ select id from test.ids where name = p $$;
grant execute on function test.id(text) to public;

create procedure test.login(p_name text) language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', test.id(p_name), 'role', 'authenticated')::text, false);
  execute 'set role authenticated';
end $$;

create procedure test.as_service() language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '', false);
  execute 'set role service_role';
end $$;

create procedure test.logout() language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', '', false);
end $$;

create function test.ok(p_cond boolean, p_label text) returns void language plpgsql as $$
begin
  if p_cond is not true then
    raise exception 'FALHOU: %', p_label;
  end if;
  insert into test.results (label) values (p_label);
end $$;
grant execute on function test.ok(boolean, text) to public;

create function test.fails(p_sql text, p_label text) returns void language plpgsql as $$
declare v_failed boolean := false;
begin
  begin
    execute p_sql;
  exception when others then
    v_failed := true;
  end;
  perform test.ok(v_failed, p_label);
end $$;
grant execute on function test.fails(text, text) to public;

grant execute on procedure test.login(text), test.logout(), test.as_service() to public;

-- ---------------------------------------------------------------------------
-- Preparação: primeiro Administrador (RN-013) e contas criadas pelo Admin
-- ---------------------------------------------------------------------------
insert into auth.users (email, encrypted_password) values ('admin@teamtalk.test', 'hash-admin');
select public.bootstrap_first_admin('admin@teamtalk.test', 'Ana Administradora');
insert into test.ids select 'admin', id from auth.users where email = 'admin@teamtalk.test';

do $$ begin
  perform test.fails($q$ select public.bootstrap_first_admin('admin@teamtalk.test', 'X') $q$,
    'RN-013: bootstrap só funciona sem Administrador existente');
end $$;

-- Simula auth.admin.createUser (service_role) com app_metadata definido no servidor.
insert into auth.users (email, encrypted_password, raw_app_meta_data, raw_user_meta_data) values
  ('bruno@teamtalk.test', 'h1', jsonb_build_object('tt_role', 'collaborator', 'tt_created_by', test.id('admin')), '{"full_name":"Bruno Colaborador"}'),
  ('carla@teamtalk.test', 'h2', jsonb_build_object('tt_role', 'collaborator', 'tt_created_by', test.id('admin')), '{"full_name":"Carla Colaboradora"}'),
  ('gil@consultoria.test', 'h3', jsonb_build_object('tt_role', 'guest', 'tt_created_by', test.id('admin'),
      'tt_guest', jsonb_build_object('can_start_direct', false, 'can_send_attachments', false)), '{"full_name":"Gil Convidado"}'),
  ('semperfil@teamtalk.test', 'h4', '{}'::jsonb, '{}'::jsonb);
insert into test.ids select split_part(email, '@', 1), id from auth.users where email <> 'admin@teamtalk.test';

do $$ begin
  perform test.ok((select count(*) from public.profiles) = 4, 'RF-001: perfis criados apenas para contas com tt_role');
  perform test.ok((select role from public.profiles where id = test.id('gil')) = 'guest', 'RF-001: convidado cadastrado com o perfil correto');
  perform test.ok(exists (select 1 from public.guest_permissions where user_id = test.id('gil')), 'RF-007: permissões do convidado criadas');
  perform test.fails($q$ insert into auth.users (email, raw_app_meta_data) values ('x@x.test', '{"tt_role":"admin"}') $q$,
    'RN-001: conta com perfil sem Administrador criador é rejeitada');
  perform test.fails(format($q$ insert into auth.users (email, raw_app_meta_data) values ('y@x.test', '{"tt_role":"admin","tt_created_by":"%s"}') $q$, test.id('bruno')),
    'RN-001: Colaborador não pode ser o criador de contas');
end $$;

-- ---------------------------------------------------------------------------
-- Novo requisito: senha provisória deve ser trocada antes de acessar o chat.
-- Testa concessão de uso único e consumo atômico na alteração de Auth.
-- ---------------------------------------------------------------------------
do $first$ begin
  perform test.ok((select count(*) from public.profiles where password_change_required) = 3,
    'Primeiro acesso: todos os usuários cadastrados pelo Admin precisam trocar senha');
end $first$;

call test.login('bruno');
do $first$ begin
  perform test.ok(not public.password_ready(), 'Primeiro acesso: Bruno permanece bloqueado antes da troca');
  perform test.fails(format('select public.start_direct_conversation(%L)', test.id('carla')),
    'Primeiro acesso: não inicia conversa com senha provisória');
  perform test.ok((select count(*) from public.list_my_conversations()) = 0,
    'Primeiro acesso: lista de conversas não vaza dados');
  perform public.grant_initial_password_change();
end $first$;
call test.logout();
update auth.users set encrypted_password = 'h1-rotated' where email = 'bruno@teamtalk.test';
do $first$ begin
  perform test.ok((select not password_change_required from public.profiles where id = test.id('bruno')),
    'Primeiro acesso: senha pessoal habilita o usuário');
  perform test.ok(not exists (select 1 from public.password_change_grants where user_id = test.id('bruno')),
    'Primeiro acesso: autorização é de uso único');
end $first$;

call test.login('carla');
do $first$ begin
  perform public.grant_initial_password_change();
end $first$;
call test.logout();
update auth.users set encrypted_password = 'h2-rotated' where email = 'carla@teamtalk.test';

call test.login('gil');
do $first$ begin
  perform public.grant_initial_password_change();
end $first$;
call test.logout();
update auth.users set encrypted_password = 'h3-rotated' where email = 'gil@consultoria.test';

do $first$ begin
  perform test.ok((select count(*) from public.profiles where password_change_required) = 0,
    'Primeiro acesso: usuários habilitados somente após a troca');
  perform test.ok((select count(*) from audit.admin_actions where action = 'first_password_changed') = 3,
    'Auditoria: três trocas iniciais de senha registradas');
end $first$;

-- ---------------------------------------------------------------------------
-- Acesso anônimo
-- ---------------------------------------------------------------------------
set role anon;
do $$ begin
  perform test.fails('select * from public.profiles', 'RNF-002: anon não lê perfis');
  perform test.fails('select * from public.messages', 'RNF-002: anon não lê mensagens');
  perform test.fails('select public.list_my_conversations()', 'RNF-002: anon não executa RPC');
end $$;
reset role;

-- ---------------------------------------------------------------------------
-- Termos de uso e conversa 1:1
-- ---------------------------------------------------------------------------
call test.login('bruno');
do $$ begin
  perform test.fails(format('select public.start_direct_conversation(%L)', test.id('carla')),
    'RF-005: sem aceite dos termos não inicia conversa');
  update public.profiles set role = 'admin' where id = auth.uid();
  perform test.ok(public.my_role() = 'collaborator', 'RNF-002: usuário não promove o próprio perfil');
  perform public.accept_terms('1.0', 'test');
  perform test.ok((select terms_accepted_at is not null from public.profiles where id = auth.uid()), 'RF-005: aceite registrado');
  insert into test.ids values ('dm_bc', public.start_direct_conversation(test.id('carla')));
  perform test.ok(public.start_direct_conversation(test.id('carla')) = test.id('dm_bc'), 'RF-008: conversa 1:1 é única por par');
end $$;
do $$ begin
  insert into public.messages (id, conversation_id, sender_id, body, created_at)
  values ('11111111-1111-1111-1111-111111111111', test.id('dm_bc'), auth.uid(), 'Olá Carla, segue a pauta.', '2000-01-01');
  perform test.ok((select created_at > now() - interval '1 minute' from public.messages where id = '11111111-1111-1111-1111-111111111111'),
    'Integridade: horário da mensagem é definido pelo servidor');
  perform test.fails(format($q$ insert into public.messages (conversation_id, sender_id, body) values (%L, %L, 'falsa') $q$, test.id('dm_bc'), test.id('carla')),
    'RNF-002: não envia mensagem em nome de outra pessoa');
  perform test.fails($q$ insert into public.messages (id, conversation_id, sender_id, body) values ('11111111-1111-1111-1111-111111111111', $q$ || quote_literal(test.id('dm_bc')) || $q$, auth.uid(), 'dup') $q$,
    'Reenvio idempotente: mesmo id não duplica mensagem');
  update public.messages set body = 'editada' where id = '11111111-1111-1111-1111-111111111111';
  perform test.ok((select body from public.messages where id = '11111111-1111-1111-1111-111111111111') = 'Olá Carla, segue a pauta.',
    'RN-010: mensagem não pode ser editada diretamente');
end $$;
call test.logout();

call test.login('carla');
do $$ begin
  perform test.fails($q$ insert into public.messages (conversation_id, sender_id, body) values ($q$ || quote_literal(test.id('dm_bc')) || $q$, auth.uid(), 'oi') $q$,
    'RF-005: sem aceite dos termos não envia mensagem');
  perform public.accept_terms('1.0');
  perform test.ok((select count(*) from public.messages where conversation_id = test.id('dm_bc')) = 1, 'RF-009: participante vê o histórico');
  perform test.ok((select unread_count from public.list_my_conversations() where id = test.id('dm_bc')) = 1, 'RF-015: contador de não lidas');
  perform public.mark_conversation_read(test.id('dm_bc'));
  perform test.ok((select unread_count from public.list_my_conversations() where id = test.id('dm_bc')) = 0, 'RF-015: marcar como lida zera o contador');
  insert into public.messages (id, conversation_id, sender_id, body)
  values ('22222222-2222-2222-2222-222222222222', test.id('dm_bc'), auth.uid(), 'Recebido, Bruno.');
  perform test.fails($q$ select public.delete_message('11111111-1111-1111-1111-111111111111') $q$,
    'RF-014: não apaga mensagem de outra pessoa');
end $$;
call test.logout();

-- Admin e convidado não leem conversa 1:1 alheia fora da auditoria
call test.login('admin');
do $$ begin
  perform test.ok((select count(*) from public.messages where conversation_id = test.id('dm_bc')) = 0, 'RF-018: Admin não lê 1:1 alheia fora da auditoria');
  perform test.ok((select count(*) from public.conversations where id = test.id('dm_bc')) = 0, 'Privacidade: Admin não lista conversas 1:1 alheias');
end $$;
call test.logout();

call test.login('gil');
do $$ begin
  perform public.accept_terms('1.0');
  perform test.ok((select count(*) from public.messages) = 0, 'RNF-002: convidado não lê conversas das quais não participa');
  perform test.ok((select count(*) from public.profiles) = 1, 'RN-004: convidado sem permissão só vê o próprio perfil');
  perform test.fails(format('select public.start_direct_conversation(%L)', test.id('bruno')), 'RF-007: convidado sem permissão não inicia 1:1');
  perform test.fails('select * from public.admin_stats()', 'RNF-002: convidado não acessa estatísticas administrativas');
end $$;
call test.logout();

-- ---------------------------------------------------------------------------
-- Apagar mensagem e auditoria
-- ---------------------------------------------------------------------------
call test.login('bruno');
do $$ begin
  perform public.delete_message('11111111-1111-1111-1111-111111111111');
  perform test.ok((select body is null and deleted_at is not null from public.messages where id = '11111111-1111-1111-1111-111111111111'),
    'RF-014: mensagem apagada deixa de exibir o conteúdo');
  perform test.fails('select * from audit.message_events', 'RF-018: Colaborador não acessa o schema de auditoria');
  perform test.fails('select * from public.audit_search()', 'RF-018: Colaborador não executa a consulta de auditoria');
  perform test.fails($q$select * from public.audit_deleted_message('11111111-1111-1111-1111-111111111111')$q$,
    'RF-018: Colaborador não pode revelar mensagem apagada pelo atalho');
end $$;
call test.logout();

call test.login('admin');
do $$
declare v_rows int; v_log_before int; v_log_after int;
begin
  perform test.fails('select * from audit.message_events', 'RF-018: nem o Admin lê o schema de auditoria sem a RPC registrada');
  select count(*) into v_rows from public.audit_search(p_conversation => test.id('dm_bc'));
  perform test.ok(v_rows = 2, 'RF-017: auditoria contém todas as mensagens da conversa');
  perform test.ok((select body from public.audit_search(p_only_deleted => true) limit 1) = 'Olá Carla, segue a pauta.',
    'RN-009: mensagem apagada preserva o conteúdo original na auditoria');
  perform test.ok((select count(*) from public.audit_access_log() where action = 'search') = 2, 'RNF-004: cada consulta à auditoria é registrada');
  perform test.ok((select body from public.audit_deleted_message('11111111-1111-1111-1111-111111111111')) = 'Olá Carla, segue a pauta.',
    'Atalho administrativo: mensagem apagada revela apenas o conteúdo original auditado');
  perform test.ok((select count(*) from public.audit_deleted_message('22222222-2222-2222-2222-222222222222')) = 0,
    'Atalho administrativo: mensagem não apagada não revela conteúdo');
  perform test.ok((select count(*) from public.audit_access_log() where action = 'view_deleted_message') = 2,
    'Atalho administrativo: cada consulta e tentativa de consulta têm registro de acesso');
  perform test.ok((select filters ->> 'conversation' from public.audit_access_log() where action = 'search' order by id limit 1) = test.id('dm_bc')::text,
    'RNF-004: o registro guarda quais filtros foram consultados');
  perform test.ok((select ok from public.audit_verify_integrity()), 'Integridade: cadeia de hashes válida');
end $$;
call test.logout();

do $$ begin
  perform test.fails('update audit.message_events set body = ''adulterado''', 'RNF-005: registros de auditoria não podem ser alterados (nem pelo dono do banco)');
  perform test.fails('delete from audit.message_events', 'RNF-005: registros de auditoria não podem ser excluídos');
  perform test.fails('truncate audit.access_log', 'RNF-005: log de acessos não pode ser truncado');
  perform test.fails($q$ delete from public.messages where id = '22222222-2222-2222-2222-222222222222' $q$, 'RNF-005: mensagens não são excluídas definitivamente');
end $$;

call test.as_service();
do $$ begin
  perform test.fails($q$ update public.messages set body = 'x' where id = '22222222-2222-2222-2222-222222222222' $q$,
    'RN-010: nem service_role edita mensagens');
end $$;
call test.logout();

-- Adulteração direta (superusuário desativando gatilhos) é detectada.
alter table audit.message_events disable trigger message_events_immutable;
update audit.message_events set body = 'adulterado' where seq = 1;
alter table audit.message_events enable trigger message_events_immutable;
call test.login('admin');
do $$ begin
  perform test.ok((select not ok and first_invalid_seq = 1 from public.audit_verify_integrity()), 'Integridade: adulteração é detectada pela cadeia de hashes');
end $$;
call test.logout();

-- ---------------------------------------------------------------------------
-- Grupos, canais e permissões do Convidado
-- ---------------------------------------------------------------------------
call test.login('bruno');
do $$ begin
  perform test.fails($q$ select public.create_collective_conversation('group', 'Diretoria', null, '{}') $q$, 'RN-006: Colaborador não cria grupos');
end $$;
call test.logout();

call test.login('admin');
do $$ begin
  insert into test.ids values ('grp', public.create_collective_conversation('group', 'Planejamento Estratégico', 'Metas 2027',
    array[test.id('bruno'), test.id('carla')]));
  insert into public.messages (conversation_id, sender_id, body) values (test.id('grp'), auth.uid(), 'Mensagem antiga do grupo');
  perform test.ok((select count(*) from public.conversation_members where conversation_id = test.id('grp')) = 3, 'RF-010: grupo criado com participantes e o Admin');
end $$;
call test.logout();

select pg_sleep(0.01);
call test.login('admin');
do $$ begin
  perform public.set_conversation_members(test.id('grp'), array[test.id('gil')], '{}');
  perform test.fails(format('select public.set_conversation_members(%L, %L, null)', test.id('dm_bc'), array[test.id('gil')]),
    'Privacidade: não adiciona participantes a conversa 1:1');
end $$;
call test.logout();

select pg_sleep(0.01);
call test.login('carla');
do $$ begin
  insert into public.messages (conversation_id, sender_id, body) values (test.id('grp'), auth.uid(), 'Mensagem nova do grupo');
  perform test.fails(format('select public.set_conversation_members(%L, %L, null)', test.id('grp'), array[test.id('bruno')]),
    'RN-006: Colaborador não gerencia participantes');
end $$;
call test.logout();

call test.login('gil');
do $$ begin
  perform test.ok((select count(*) from public.messages where conversation_id = test.id('grp')) = 1,
    'RN-005: convidado sem permissão não vê histórico anterior à entrada');
  perform test.ok((select count(*) from public.profiles) = 4, 'RN-004: convidado vê os participantes das suas conversas');
  perform test.fails($q$ insert into public.messages (conversation_id, sender_id, body, attachment_path, attachment_name, attachment_size)
    values ($q$ || quote_literal(test.id('grp')) || $q$, auth.uid(), null, $q$ || quote_literal(test.id('grp')::text || '/a.pdf') || $q$, 'a.pdf', 10) $q$,
    'RF-013: convidado sem permissão não envia anexos');
  perform test.ok(not public.can_upload_attachment(test.id('grp')::text || '/a.pdf'), 'RF-013: storage bloqueia upload do convidado sem permissão');
  insert into public.messages (conversation_id, sender_id, body) values (test.id('grp'), auth.uid(), 'Convidado participa do grupo');
end $$;
call test.logout();

call test.login('admin');
do $$ begin
  perform public.set_guest_permissions(test.id('gil'), true, true, true);
end $$;
call test.logout();

call test.login('gil');
do $$ begin
  perform test.ok((select count(*) from public.messages where conversation_id = test.id('grp')) = 3, 'RF-007: permissão concedida libera o histórico anterior');
  perform test.ok(public.can_upload_attachment(test.id('grp')::text || '/b.pdf'), 'RF-007: permissão concedida libera anexos');
  insert into test.ids values ('dm_gb', public.start_direct_conversation(test.id('bruno')));
  perform test.ok(test.id('dm_gb') is not null, 'RF-007: permissão concedida libera iniciar 1:1');
  perform test.ok(not public.can_upload_attachment(test.id('dm_bc')::text || '/x.pdf'), 'Storage: não envia anexo para conversa da qual não participa');
end $$;
call test.logout();

-- Revogação
call test.login('admin');
do $$ begin
  perform public.set_guest_permissions(test.id('gil'), false, false, false);
  perform public.set_conversation_members(test.id('grp'), null, array[test.id('gil')]);
end $$;
call test.logout();
call test.login('gil');
do $$ begin
  perform test.ok((select count(*) from public.messages where conversation_id = test.id('grp')) = 0, 'RF-007: revogar participação remove o acesso ao grupo');
end $$;
call test.logout();

-- ---------------------------------------------------------------------------
-- Anexos: leitura pelo Storage
-- ---------------------------------------------------------------------------
call test.login('bruno');
do $$ begin
  insert into storage.objects (bucket_id, name) values ('attachments', test.id('grp')::text || '/relatorio.pdf');
  insert into public.messages (id, conversation_id, sender_id, attachment_path, attachment_name, attachment_size, attachment_mime)
  values ('33333333-3333-3333-3333-333333333333', test.id('grp'), auth.uid(), test.id('grp')::text || '/relatorio.pdf', 'relatorio.pdf', 1024, 'application/pdf');
  perform test.fails(format($q$ insert into storage.objects (bucket_id, name) values ('attachments', %L) $q$, gen_random_uuid()::text || '/x.pdf'),
    'Storage: upload só na pasta de conversa da qual participa');
  perform test.fails(format($q$ insert into public.messages (conversation_id, sender_id, attachment_path, attachment_name, attachment_size) values (%L, auth.uid(), %L, 'x', 20000000) $q$,
    test.id('grp'), test.id('grp')::text || '/grande.bin'), 'RF-013: limite de 15 MB por arquivo');
end $$;
call test.logout();
call test.login('carla');
do $$ begin
  perform test.ok((select count(*) from storage.objects where name like '%relatorio.pdf') = 1, 'RF-013: participante pode baixar o anexo');
end $$;
call test.logout();
call test.login('gil');
do $$ begin
  perform test.ok((select count(*) from storage.objects) = 0, 'RF-013: não participante não acessa o anexo');
end $$;
call test.logout();
call test.login('bruno');
do $$ begin
  perform public.delete_message('33333333-3333-3333-3333-333333333333');
end $$;
call test.logout();
call test.login('carla');
do $$ begin
  perform test.ok((select count(*) from storage.objects) = 0, 'RF-014: anexo de mensagem apagada some para os participantes');
end $$;
call test.logout();
call test.login('admin');
do $$ begin
  perform test.ok(public.audit_attachment_path((select event_id from public.audit_search(p_query => 'relatorio') limit 1)) like '%/relatorio.pdf',
    'RN-008: anexo apagado continua disponível para a auditoria');
end $$;
call test.logout();

-- ---------------------------------------------------------------------------
-- Senhas (RF-003, RF-004, RN-002)
-- ---------------------------------------------------------------------------
call test.login('bruno');
do $$ begin
  perform test.fails('select public.grant_password_change(test.id(''admin''), auth.uid())', 'RF-004: usuário não emite autorização de troca de senha');
end $$;
call test.logout();

do $$ begin
  perform test.fails($q$ update auth.users set encrypted_password = 'nova' where email = 'bruno@teamtalk.test' $q$,
    'RF-004: troca da própria senha pela API do Auth é bloqueada no banco');
end $$;

call test.as_service();
do $$ begin
  perform public.grant_password_change(test.id('admin'), test.id('bruno'));
  perform test.fails(format('select public.grant_password_change(%L, %L)', test.id('admin'), test.id('admin')),
    'RN-013: senha de Administrador não é alterada pela interface');
  perform test.fails(format('select public.grant_password_change(%L, %L)', test.id('carla'), test.id('bruno')),
    'RF-003: somente Administrador autoriza troca de senha');
end $$;
call test.logout();
update auth.users set encrypted_password = 'nova-pelo-admin' where email = 'bruno@teamtalk.test';
do $$ begin
  perform test.ok(not exists (select 1 from public.password_change_grants), 'RF-003: autorização de troca é de uso único');
  perform test.fails($q$ update auth.users set encrypted_password = 'outra' where email = 'bruno@teamtalk.test' $q$,
    'RF-003: autorização consumida não permite nova troca');
end $$;

call test.login('admin');
do $$ begin
  perform test.ok((select count(*) from public.admin_recent_actions() where action = 'password_changed') = 1, 'Auditoria: troca de senha registrada');
  perform test.ok((select count(*) from public.admin_recent_actions() where action = 'user_created') = 3, 'Auditoria: cadastros registrados');
  perform test.ok((select users from public.admin_stats()) = 4, 'Painel: estatísticas disponíveis ao Admin');
end $$;
call test.logout();


-- ---------------------------------------------------------------------------
-- User lifecycle: disabling blocks RLS/RPC even with active JWT.
-- Permanent delete only for an inactive user with no legal/business history.
-- ---------------------------------------------------------------------------
call test.as_service();
do $lifecycle$ begin
  perform public.set_user_active(test.id('admin'),test.id('carla'),false);
  perform test.ok((select not is_active from public.profiles where id=test.id('carla')),
    'Admin: desativação altera estado sem apagar perfil');
  perform test.fails(format('select public.set_user_active(%L, %L, false)',
    test.id('admin'),test.id('admin')), 'Admin: administrador nunca pode ser desativado');
  perform test.fails(format('select public.set_user_active(%L, %L, false)',
    test.id('bruno'),test.id('gil')), 'Admin: colaborador não desativa outros');
end $lifecycle$;
call test.logout();
call test.login('carla');
do $lifecycle$ begin
  perform test.ok(public.my_role() IS NULL, 'Bloqueio: papel ausente para usuário desativado');
  perform test.ok(not public.password_ready(), 'Bloqueio: senha válida não libera app');
  perform test.ok((select count(*) from public.list_my_conversations())=0,
    'Bloqueio: inbox não expõe histórico para desativado');
  perform test.ok((select count(*) from public.messages)=0,
    'Bloqueio: RLS impede leitura de mensagens');
  perform test.fails('select public.grant_initial_password_change()',
    'Bloqueio: não pode iniciar troca de senha');
end $lifecycle$;
call test.logout();
call test.as_service();
do $lifecycle$ begin
  perform public.set_user_active(test.id('admin'),test.id('carla'),true);
  perform test.ok((select is_active from public.profiles where id=test.id('carla')),
    'Admin: reativação restaura estado e mantém dados');
  perform public.set_user_active(test.id('admin'),test.id('bruno'),false);
  perform test.fails(format('select public.grant_test_user_deletion(%L,%L)',
    test.id('admin'),test.id('bruno')),
    'Exclusão: conta com mensagens e auditoria não pode ser excluída');
  perform public.set_user_active(test.id('admin'),test.id('bruno'),true);
end $lifecycle$;
call test.logout();

insert into auth.users(email,encrypted_password,raw_app_meta_data,raw_user_meta_data)
values('teste-remocao@teamtalk.test','hashtest',
  jsonb_build_object('tt_role','collaborator','tt_created_by',test.id('admin')),
  '{"full_name":"Pessoa de Teste"}');
insert into test.ids select 'teste-remocao',id from auth.users
where email='teste-remocao@teamtalk.test';

call test.as_service();
do $lifecycle$ begin
  perform test.fails(format('select public.grant_test_user_deletion(%L,%L)',
    test.id('admin'),test.id('teste-remocao')),
    'Exclusão: conta ativa não recebe autorização');
  perform public.set_user_active(test.id('admin'),test.id('teste-remocao'),false);
end $lifecycle$;
call test.logout();
do $lifecycle$ begin
  perform test.fails($q$delete from auth.users where email='teste-remocao@teamtalk.test'$q$,
    'Exclusão: Auth não remove perfil sem autorização de uso único');
end $lifecycle$;

call test.as_service();
do $lifecycle$ begin
  perform public.grant_test_user_deletion(test.id('admin'),test.id('teste-remocao'));
end $lifecycle$;
call test.logout();
delete from auth.users where email='teste-remocao@teamtalk.test';
do $lifecycle$ begin
  perform test.ok(not exists(select 1 from public.profiles where id=test.id('teste-remocao')),
    'Exclusão: perfil de teste apagado junto ao Auth');
  perform test.ok(exists(select 1 from audit.admin_actions
                         where action='test_user_deleted'
                         and target_user_id=test.id('teste-remocao')),
    'Exclusão: registro de auditoria preservado');
end $lifecycle$;

select count(*) || ' verificações aprovadas' as resultado from test.results;
