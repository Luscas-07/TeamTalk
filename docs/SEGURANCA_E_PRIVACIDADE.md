# TeamTalk — Segurança, privacidade e pendências de LGPD

> Este documento **não** declara conformidade jurídica. Não houve validação jurídica nem contato com a Shopee (PD-15). A Shopee é cliente de um estudo de caso acadêmico.

## 1. Controles implementados

| Controle | Implementação | Requisito |
| --- | --- | --- |
| Senhas | Somente hash no Supabase Auth; nunca exibidas após salvas; mínimo de 12 caracteres | RNF-001, RN-014, RN-015 |
| Sem autocadastro | Perfil só nasce com `app_metadata.tt_role`, definido pela API administrativa; contas sem perfil não acessam nada | RN-001 |
| Troca de senha só pelo Admin | Gatilho em `auth.users` exige autorização de uso único emitida pelo servidor | RF-003, RF-004 |
| Autorização no banco | RLS em todas as tabelas; escrita sensível só por RPC com checagem de perfil | RNF-002 |
| Isolamento de conversas | Mensagens visíveis só para participantes; Admin não lê conversas 1:1 alheias fora da auditoria | RNF-002 |
| Limites do Convidado | Histórico anterior, anexos e início de 1:1 controlados no banco | RF-007, RN-005 |
| Chave secreta | Só em `/api/admin/*` (servidor), após validar o Admin; nunca com prefixo `NEXT_PUBLIC_` | — |
| Auditoria isolada | Schema `audit` fora da API; acesso só por RPC registrada | RF-018, RNF-004 |
| Imutabilidade | Gatilhos bloqueiam UPDATE/DELETE/TRUNCATE, inclusive para `service_role` | RNF-005 |
| Detecção de adulteração | Cadeia de hashes SHA-256 verificável pelo Admin | integridade |
| Transporte | HTTPS (Vercel/Supabase) + HSTS, `X-Frame-Options: DENY`, `nosniff` | RNF-003 |
| CSRF | Rotas administrativas recusam origem diferente | — |
| Push e notificações | Texto genérico, sem remetente nem conteúdo | RNF-007 |
| Dispositivo | O service worker não guarda mensagens em cache | privacidade |
| Realtime | Só eventos INSERT/UPDATE (filtrados por RLS); não assina DELETE, que o Realtime não filtra | privacidade |

**Sem criptografia de ponta a ponta:** o modelo de auditoria exige leitura administrativa. Os termos de uso informam isso.

## 2. Riscos conhecidos

| ID | Risco | Mitigação atual | Situação |
| --- | --- | --- | --- |
| R-01 | Dados em provedores terceiros (Supabase, Vercel) | Autorização no banco, HTTPS, registro de acessos | aceito e documentado (PD-07) |
| R-03 | Admin concentra poder | Todo acesso à auditoria é registrado; ações administrativas registradas | reduzido, não eliminado |
| R-04 | Retenção indefinida | — | **pendente de validação jurídica/LGPD** |
| R-06 | Exposição da senha inicial | Entrega fora do app; senha não reexibida | depende do processo do Admin |
| R-08 | Sem desativação de contas | Convidado: revogar permissões/participações; demais: correção manual no banco | PD-19 em aberto |
| S-01 | Superusuário do banco pode desativar gatilhos | Cadeia de hashes detecta a alteração | detecção, não prevenção |
| S-02 | Anexos órfãos (upload concluído, mensagem não gravada) | Caminho determinístico pelo id evita duplicar | limpeza periódica a definir |
| S-03 | Gatilhos em `auth.users` dependem do Supabase manter esse suporte | Testar em cada atualização da plataforma | monitorar |

## 3. Pendências de LGPD (para o PO e o Tech Lead)

1. Base legal para o tratamento das mensagens e para a auditoria integral.
2. Prazo de retenção (hoje indefinido — PD-05) e descarte.
3. Atendimento a direitos do titular (acesso, correção, eliminação) frente à auditoria imutável.
4. Encarregado (DPO) e canal de contato.
5. Transferência internacional (região dos servidores Supabase/Vercel).
6. Texto final dos termos de uso (PD-04) e política de privacidade.
7. Relatório de impacto (RIPD), recomendado pelo volume de dados corporativos auditados.
