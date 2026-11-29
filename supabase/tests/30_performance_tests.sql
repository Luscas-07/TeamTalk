-- =============================================================================
-- Desempenho das consultas usadas na abertura de uma conversa (com RLS ativa).
-- Executa depois dos demais testes, no mesmo banco descartável, e mede o custo
-- no banco das chamadas que o app faz ao abrir um chat:
--   - histórico: select * from messages where conversation_id = ? order by
--     created_at desc limit 50 (avaliando a política messages_select por linha);
--   - lista de conversas: list_my_conversations();
--   - leitura: mark_conversation_read().
-- Inclui o caso extremo de um Convidado sem acesso ao histórico anterior em um
-- grupo grande (a RLS precisa descartar muitas linhas antes de achar 50).
-- Não altera migrações nem políticas; apenas mede e falha acima dos limites.
-- =============================================================================
\set ON_ERROR_STOP on
set client_min_messages = warning;
truncate test.results;

create temporary table perf (caso text, ms numeric, linhas int);
grant all on perf to public;

-- Volume: 5.000 mensagens na conversa 1:1 Bruno–Carla e 5.000 antigas no grupo.
alter table public.messages disable trigger user;
insert into public.messages (conversation_id, sender_id, body, created_at)
select test.id('dm_bc'), case when g % 2 = 0 then test.id('bruno') else test.id('carla') end,
       'Mensagem de carga ' || g, now() - make_interval(mins => 10000 - g)
from generate_series(1, 5000) g;
insert into public.messages (conversation_id, sender_id, body, created_at)
select test.id('grp'), test.id('carla'), 'Histórico antigo ' || g, now() - make_interval(days => 30, mins => 5000 - g)
from generate_series(1, 5000) g;
alter table public.messages enable trigger user;
insert into public.conversation_members (conversation_id, user_id, joined_at)
values (test.id('grp'), test.id('gil'), now())
on conflict do nothing;
update public.conversation_members set joined_at = now() where conversation_id = test.id('grp') and user_id = test.id('gil');
alter table public.messages disable trigger user;
insert into public.messages (conversation_id, sender_id, body, created_at)
select test.id('grp'), test.id('carla'), 'Depois da entrada ' || g, now() + make_interval(secs => g)
from generate_series(1, 5) g;
alter table public.messages enable trigger user;
analyze public.messages;
analyze public.conversation_members;

create function test.timed(p_case text, p_sql text, p_runs int default 30) returns void language plpgsql as $$
declare t0 timestamptz; n int; total numeric := 0;
begin
  execute p_sql; -- aquecimento (cache de plano e páginas)
  for i in 1..p_runs loop
    t0 := clock_timestamp();
    execute 'select count(*) from (' || p_sql || ') q' into n;
    total := total + extract(epoch from clock_timestamp() - t0) * 1000;
  end loop;
  insert into perf values (p_case, round(total / p_runs, 2), n);
end $$;
grant execute on function test.timed(text, text, int) to public;

call test.login('carla');
do $$ begin
  perform test.timed('Histórico 1:1 (50 de 5.000)', format(
    'select * from public.messages where conversation_id = %L order by created_at desc limit 50', test.id('dm_bc')));
  perform test.timed('Histórico 1:1, página anterior', format(
    'select * from public.messages where conversation_id = %L and created_at < now() - interval ''3 days'' order by created_at desc limit 50', test.id('dm_bc')));
  perform test.timed('Histórico de grupo (50 de 5.000)', format(
    'select * from public.messages where conversation_id = %L order by created_at desc limit 50', test.id('grp')));
  perform test.timed('Lista de conversas', 'select * from public.list_my_conversations()');
  perform test.timed('Marcar como lida', format('select public.mark_conversation_read(%L)', test.id('dm_bc')));
end $$;
\echo '→ Plano do histórico 1:1 (Colaborador):'
explain (analyze, costs off, timing off, summary on)
  select * from public.messages where conversation_id = (select test.id('dm_bc')) order by created_at desc limit 50;
call test.logout();

call test.login('gil');
do $$ begin
  -- Sem limite: a RLS descarta as 5.000 linhas invisíveis uma a uma.
  perform test.timed('Convidado sem limite (grupo, informativo)', format(
    'select * from public.messages where conversation_id = %L order by created_at desc limit 50', test.id('grp')), 5);
  -- Como o app consulta agora: a partir da entrada do Convidado (RN-005).
  perform test.timed('Convidado com limite de entrada (grupo)', format(
    'select * from public.messages where conversation_id = %L and created_at >= %L order by created_at desc limit 50',
    test.id('grp'), (select joined_at from public.conversation_members where conversation_id = test.id('grp') and user_id = auth.uid())));
  perform test.ok((select joined_at from public.conversation_members where conversation_id = test.id('grp') and user_id = auth.uid()) is not null,
    'Convidado lê a própria data de entrada (limite do histórico)');
end $$;
call test.logout();

select rpad(caso, 42) || lpad(ms::text, 9) || ' ms  (' || linhas || ' linhas)' as "desempenho no banco" from perf;

do $$ begin
  perform test.ok((select ms from perf where caso = 'Histórico 1:1 (50 de 5.000)') < 25, 'Histórico 1:1: até 25 ms no banco');
  perform test.ok((select linhas from perf where caso = 'Histórico 1:1 (50 de 5.000)') = 50, 'Histórico 1:1: devolve a página de 50');
  perform test.ok((select ms from perf where caso = 'Histórico de grupo (50 de 5.000)') < 25, 'Histórico de grupo: até 25 ms no banco');
  perform test.ok((select ms from perf where caso = 'Lista de conversas') < 50, 'Lista de conversas: até 50 ms no banco');
  perform test.ok((select ms from perf where caso = 'Marcar como lida') < 25, 'Marcar como lida: até 25 ms no banco');
  perform test.ok((select ms from perf where caso = 'Convidado com limite de entrada (grupo)') < 25, 'Convidado em grupo grande (com limite): até 25 ms no banco');
  perform test.ok((select linhas from perf where caso = 'Convidado com limite de entrada (grupo)') = (select linhas from perf where caso = 'Convidado sem limite (grupo, informativo)'),
    'Convidado: o limite não muda o resultado (mesmas mensagens visíveis)');
end $$;

select count(*) || ' verificações de desempenho aprovadas' as resultado from test.results;
