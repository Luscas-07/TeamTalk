# TeamTalk — Estado da implementação (branch `feat/issue-6-app-mvp`)

> **Data:** 27/11/2026 · **Origem:** código gerado com apoio de IA, aguardando revisão humana (Frontend, Backend, Tech Lead) e aceite do PO.
> Este documento distingue o que está **implementado e testado**, o que está **implementado sem teste contra Supabase real**, o que é **protótipo/dado demonstrativo** e o que está **pendente**. Nada aqui representa deploy de produção.

## 1. Legenda

| Situação | Significado |
| --- | --- |
| ✅ Implementado e testado | Código no PR + teste automatizado executado (ver seção 4). |
| 🟡 Implementado, falta teste em Supabase real | Código pronto; testado no banco descartável e/ou no modo demonstração, mas ainda não num projeto Supabase/Vercel. |
| 🧪 Protótipo / demonstração | Funciona apenas com dados fictícios do modo demonstração. |
| ⏳ Pendente | Não implementado nesta entrega. |
| ❓ Em discussão | Depende de decisão ainda aberta nos requisitos (não foi tratado como definitivo). |

## 2. Requisitos funcionais (TT-REQ-001 v0.6)

| RF | Descrição resumida | Prioridade | Situação | Onde |
| --- | --- | --- | --- | --- |
| RF-001 | Admin cadastra usuários e define senha inicial | Must | 🟡 (banco ✅) | `api/admin/users`, gatilho `handle_new_auth_user`, tela `/admin/usuarios/novo` |
| RF-002 | Login por e-mail e senha, logout | Must | 🟡 | Supabase Auth, `/login`, `proxy.ts` |
| RF-003 | Admin altera senha de Colaborador/Convidado | Must | 🟡 (banco ✅) | `api/admin/users/[id]/password`, `grant_password_change` |
| RF-004 | Sem autocadastro e sem troca da própria senha | Must | ✅ no banco | gatilho `guard_password_change` bloqueia a troca sem autorização do Admin |
| RF-005 | Termos no primeiro acesso, aceite registrado | Must | ✅ | `/termos`, `accept_terms`, `terms_acceptances` |
| RF-007 | Permissões do Convidado | Must | ✅ | `/admin/permissoes`, `set_guest_permissions`, RLS |
| RF-008 | Mensagens 1:1 em tempo real | Must | 🟡 (RLS ✅) | `ChatView`, Supabase Realtime |
| RF-009 | Histórico ao abrir conversa | Must | ✅ | paginação de 50 mensagens |
| RF-010 | Admin cria grupos e gerencia participantes | Should (antecipado) | ✅ | `/admin/conversas` |
| RF-011 | Admin cria canais e gerencia participantes | Should (antecipado) | ✅ | `/admin/conversas` |
| RF-012 | Mensagens em grupos e canais | Should (antecipado) | ✅ | `/grupos`, `/canais` |
| RF-013 | Anexos até 15 MB | Should (antecipado) | 🟡 | bucket privado `attachments`; ❓ tipos permitidos e armazenamento definitivo (PD-09) |
| RF-014 | Apagar a própria mensagem | Should (antecipado) | ✅ | `delete_message`; conteúdo some, auditoria preserva |
| RF-015 | Notificações internas | Should (antecipado) | ✅ | contadores, avisos no app, `/notificacoes` |
| RF-016 | Push com o app fechado | Should | ⏳ | service worker já trata `push` com aviso genérico; faltam assinatura VAPID, tabela e função de envio |
| RF-017 | Registrar todas as mensagens para auditoria | Must | ✅ | schema `audit`, gatilhos, cadeia de hashes |
| RF-018 | Só o Admin consulta a auditoria | Must | ✅ | RPCs `audit_*`, `/admin/auditoria` |

> As funções **Should** foram implementadas porque o prompt de desenvolvimento pedia o produto completo de forma incremental. **Elas não alteram a priorização do PO**: o PR pode ser revisado e integrado por partes, e o PO/Tech Lead podem decidir adiar a ativação.

## 3. Requisitos não funcionais

| RNF | Situação | Observação |
| --- | --- | --- |
| RNF-001 senhas como hash | ✅ | Senhas só no Supabase Auth (bcrypt). Nenhuma tela exibe senha salva. |
| RNF-002 autorização no banco | ✅ | RLS em todas as tabelas + RPCs `SECURITY DEFINER` com checagem de perfil. 71 verificações automatizadas. |
| RNF-003 HTTPS | 🟡 | Vercel/Supabase usam HTTPS; cabeçalho HSTS configurado em `next.config.ts`. |
| RNF-004 registro de acesso à auditoria | ✅ | `audit.access_log`, inclusive listagem, anexo e verificação de integridade. |
| RNF-005 integridade | ✅ | Gatilhos bloqueiam UPDATE/DELETE/TRUNCATE; cadeia SHA-256 detecta adulteração direta. |
| RNF-006 retenção indefinida | ✅ técnico / ❓ jurídico | LGPD não validada (ver `SEGURANCA_E_PRIVACIDADE.md`). |
| RNF-007 push genérico | 🟡 | Notificação do navegador e handler de push usam texto genérico. |
| RNF-008 entrega ≤ 2 s / 50 usuários | ⏳ medir | Meta de teste; precisa de projeto Supabase para medir. |
| RNF-009 layouts mobile e desktop | ✅ | Mobile: barra inferior e tela cheia; desktop: menu lateral + lista + mensagens. |
| RNF-010 navegadores | 🟡 | Testado em Chromium (mobile e desktop emulados). Falta Android, iOS 16.4+, Edge, Firefox, Safari reais. |
| RNF-011 português e inglês | ✅ | Dicionários com as mesmas chaves (teste automatizado); preferência salva no perfil. |
| RNF-012 histórico ≤ 3 s | ⏳ medir | — |
| RNF-013 backup | ⏳ | Depende do plano Supabase escolhido. |
| RNF-014 contraste AA e alvos 44 px | 🟡 | Paleta ajustada (botões usam `#D63D1C`, 4,6:1); alvos principais ≥ 44 px. Falta auditoria com ferramenta. |

## 4. Testes executados nesta entrega

| Teste | Como executar | Resultado em 27/11/2026 |
| --- | --- | --- |
| Migrações + RLS + auditoria | `npm run test:db` (PostgreSQL 16 descartável com stub do Supabase) | **71 verificações aprovadas** |
| Lint (ESLint + regras React) | `npm run lint` | sem erros |
| Tipos | `npm run typecheck` | sem erros |
| Unitários (utils, i18n) | `npm test` | 6 testes aprovados |
| Build de produção | `npm run build` | concluído (25 rotas) |
| Fluxos de interface (Playwright, modo demonstração, 390×844 e 1440×900) | roteiro manual automatizado fora do repositório | 14 fluxos aprovados, sem erros no console: falha de conexão e reenvio, apagar mensagem, limite de 15 MB, anexo, validação de senha, cadastro de convidado, criação de canal, termos no 1º acesso, bloqueio de convidado, histórico limitado, auditoria de apagadas, inglês e tema escuro |

**Não testado ainda:** integração com um projeto Supabase real (Auth, Realtime, Storage), rotas `/api/admin/*` contra a API administrativa, Preview na Vercel, dispositivos físicos, metas de desempenho.

## 5. Dados demonstrativos

- `NEXT_PUBLIC_TT_DEMO_MODE=true` ativa o **modo demonstração**: dados fictícios em memória do navegador (`src/lib/data/demo-api.ts`), com faixa permanente na tela avisando que nada é enviado a servidores.
- Pessoas e e-mails `*.demo` são **fictícios**. Os grupos/canais "Diretoria", "Planejamento Estratégico", "Inteligência de Mercado", "Projetos Estratégicos" e "Comunicados Corporativos" são exemplos fictícios pedidos no prompt.
- O modo demonstração reproduz as regras de acesso do banco para apresentação, mas **não é** a fonte de verdade de segurança.

## 6. Pendências e decisões em aberto

- ❓ PD-04: redação final dos termos (o texto atual é modelo).
- ❓ PD-09: tipos de anexo permitidos e local definitivo de armazenamento.
- ❓ PD-13: confirmação do PO sobre ativar já as funções Should.
- ❓ PD-19: correção de contas cadastradas por engano (fora da interface).
- ⏳ RF-016 push com app fechado (VAPID + tabela de assinaturas + função de envio).
- ⏳ Indicadores de entrega/leitura: **propostos**, não implementados (só "enviando / enviada / não enviada").
- ⏳ Medições de desempenho (RNF-008, RNF-012) e testes em dispositivos reais.

## 7. Refatoração UX/UI e gestão administrativa (branch `feat/ux-admin-contextual`, 28/11/2026)

| Item | Situação | Onde |
| --- | --- | --- |
| Conversas vazias com atalho "Cadastrar colaborador" (só Admin) | ✅ | `ConversationListPane`, `/conversas/nova` |
| Cadastro com retorno e "Iniciar conversa com …" | ✅ | `/admin/usuarios/novo?voltar=…&iniciar=1` |
| Nova conversa: voltar, busca, "nenhum colaborador" × "sem resultado", sem conversar consigo mesmo | ✅ | `/conversas/nova` |
| Criar grupo/canal na própria seção | ✅ | `/grupos/novo`, `/canais/novo` |
| Detalhes com editar, participantes, arquivar/reativar, atalho de auditoria e alterações recentes | ✅ (🟡 depende da migração 0009 no Supabase) | `/…/[id]/detalhes` |
| Menu de 3 pontos no cabeçalho (Admin), acessível por teclado | ✅ | `ActionMenu` |
| Canal com publicação restrita ao Administrador | ✅ (🟡 migração 0009) | RLS `can_post` |
| Arquivamento no lugar de exclusão (preserva auditoria) | ✅ (🟡 migração 0009) | RPC `set_conversation_archived` |
| Confirmação antes de remover participante e arquivar | ✅ | `ConfirmDialog` |
| 320 px sem rolagem horizontal | ✅ testado em 16 telas | — |

**Testes desta etapa:** 79 + 29 verificações de banco (RLS/auditoria/primeiro acesso/gestão), lint, tipos, unitários, build e 20 fluxos de interface automatizados (375 px e 320 px). Decisões e pendências: [DECISOES_PENDENTES_UX.md](DECISOES_PENDENTES_UX.md).
