-- =============================================================================
-- Testes da migração 0009 (gestão de grupos e canais). Executa depois de
-- 10_rls_tests.sql, no mesmo banco descartável, reaproveitando seus usuários.
-- Estado herdado: grupo 'grp' com admin, bruno e carla; carla habilitada.
-- =============================================================================
\set ON_ERROR_STOP on
set client_min_messages = warning;
truncate test.results;

-- Canal com publicação restrita ao Administrador
call test.login('admin');
do $$ begin
  insert into test.ids values ('chn', public.create_collective_conversation('channel', 'Comunicados Corporativos', null, array[test.id('carla')]));
  perform public.update_collective_conversation(test.id('chn'), 'Comunicados Corporativos', 'Avisos oficiais', 'admins');
  perform test.ok((select posting_policy from public.conversations where id = test.id('chn')) = 'admins',
    'Canal: Admin define que só Administradores publicam');
  insert into public.messages (conversation_id, sender_id, body) values (test.id('chn'), auth.uid(), 'Aviso oficial');
  perform test.ok(public.can_post(test.id('chn')), 'Canal restrito: Admin publica');
  perform test.fails(format($q$ select public.update_collective_conversation(%L, 'Planejamento', null, 'admins') $q$, test.id('grp')),
    'Grupo: restrição de publicação não se aplica a grupos (regra não definida)');
  perform test.fails(format($q$ select public.update_collective_conversation(%L, 'X', null, null) $q$, test.id('dm_bc')),
    'Conversa 1:1 não é editável');
  perform test.fails(format($q$ select public.set_conversation_archived(%L, true) $q$, test.id('dm_bc')),
    'Conversa 1:1 não é arquivável');
end $$;
call test.logout();

call test.login('carla');
do $$ begin
  perform test.ok(not public.can_post(test.id('chn')), 'Canal restrito: Colaborador não publica');
  perform test.fails(format($q$ insert into public.messages (conversation_id, sender_id, body) values (%L, auth.uid(), 'tentativa') $q$, test.id('chn')),
    'Canal restrito: RLS bloqueia mensagem do Colaborador');
  perform test.ok(not public.can_upload_attachment(test.id('chn')::text || '/a.pdf'), 'Canal restrito: Colaborador não envia anexo');
  perform test.ok((select count(*) from public.messages where conversation_id = test.id('chn')) = 1, 'Canal restrito: Colaborador lê os avisos');
  perform test.ok((select posting_policy from public.list_my_conversations() where id = test.id('chn')) = 'admins',
    'Lista de conversas informa a política de publicação');
  perform test.fails(format($q$ select public.update_collective_conversation(%L, 'Invasão', null, 'all') $q$, test.id('chn')),
    'Colaborador não edita canal');
  perform test.fails(format($q$ select public.set_conversation_archived(%L, true) $q$, test.id('grp')),
    'Colaborador não arquiva grupo');
end $$;
call test.logout();

-- Edição registrada com antes/depois
call test.login('admin');
do $$ begin
  perform public.update_collective_conversation(test.id('grp'), 'Planejamento 2027', 'Ciclo anual', null);
  perform test.ok((select name from public.conversations where id = test.id('grp')) = 'Planejamento 2027', 'Grupo: Admin edita nome e descrição');
  perform test.ok((select details -> 'before' ->> 'name' from public.admin_recent_actions(50) where action = 'conversation_updated' and target_id = test.id('grp')::text order by id desc limit 1) = 'Planejamento Estratégico',
    'Auditoria: edição registra valores anteriores');
  perform test.fails(format($q$ select public.update_collective_conversation(%L, 'x', null, null) $q$, test.id('grp')),
    'Validação: nome com menos de 2 caracteres é recusado');
end $$;
call test.logout();

-- Arquivamento preserva tudo e bloqueia novas mensagens
create temporary table pre as select count(*) as n from audit.message_events where conversation_id = (select id from test.ids where name = 'grp');
grant select on pre to public;
call test.login('admin');
do $$ begin
  perform public.set_conversation_archived(test.id('grp'), true);
  perform public.set_conversation_archived(test.id('grp'), true); -- idempotente
  perform test.ok((select archived_at is not null and archived_by = auth.uid() from public.conversations where id = test.id('grp')),
    'Arquivar: data e responsável registrados');
  perform test.fails(format($q$ select public.set_conversation_members(%L, %L, null) $q$, test.id('grp'), array[test.id('gil')]),
    'Arquivado: participantes não mudam sem reativar');
  perform test.fails(format($q$ select public.update_collective_conversation(%L, 'Outro nome', null, null) $q$, test.id('grp')),
    'Arquivado: edição exige reativar');
  delete from public.conversations where id = test.id('grp');
  perform test.ok(exists (select 1 from public.conversations where id = test.id('grp')), 'Exclusão direta pela API não remove a conversa');
end $$;
call test.logout();

call test.login('carla');
do $$ begin
  perform test.ok(not public.can_post(test.id('grp')), 'Arquivado: participante não publica');
  perform test.fails(format($q$ insert into public.messages (conversation_id, sender_id, body) values (%L, auth.uid(), 'depois') $q$, test.id('grp')),
    'Arquivado: RLS bloqueia novas mensagens');
  perform test.ok((select count(*) from public.messages where conversation_id = test.id('grp')) > 0, 'Arquivado: histórico continua legível');
  perform test.ok((select archived_at is not null from public.list_my_conversations() where id = test.id('grp')), 'Lista de conversas informa o arquivamento');
end $$;
call test.logout();

do $$ begin
  perform test.ok((select count(*) from audit.message_events where conversation_id = test.id('grp')) = (select n from pre),
    'Arquivar não remove eventos de auditoria');
  perform test.ok((select count(*) from audit.admin_actions where action = 'conversation_archived' and target_id = test.id('grp')::text) = 1,
    'Auditoria: arquivamento registrado uma vez');
  perform test.fails(format('delete from public.conversations where id = %L', test.id('grp')),
    'Integridade: conversa com mensagens não pode ser excluída nem pelo dono do banco');
end $$;

call test.login('admin');
do $$ begin
  perform public.set_conversation_archived(test.id('grp'), false);
  perform test.ok((select count(*) from public.admin_recent_actions(200) where action = 'conversation_unarchived') = 1, 'Auditoria: reativação registrada');
end $$;
call test.logout();

call test.login('carla');
do $$ begin
  perform test.ok(public.can_post(test.id('grp')), 'Reativado: participante volta a publicar');
  insert into public.messages (conversation_id, sender_id, body) values (test.id('grp'), auth.uid(), 'De volta');
end $$;
call test.logout();

-- Senha provisória continua bloqueando (Bruno teve a senha trocada pelo Admin)
call test.login('bruno');
do $$ begin
  perform test.ok(not public.can_post(test.id('grp')), 'Primeiro acesso: senha provisória impede publicar mesmo em grupo ativo');
end $$;
call test.logout();

select count(*) || ' verificações de gestão de conversas aprovadas' as resultado from test.results;
