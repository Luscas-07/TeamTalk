# TeamTalk — Decisões da refatoração UX/UI e pendências de regra de negócio

> Branch `feat/ux-admin-contextual` (sobre o PR #26). Onde a regra de negócio não estava definida, a decisão ficou **registrada aqui**, sem inventar regra.

## Decisões tomadas (e por quê)

| ID | Decisão | Motivo |
| --- | --- | --- |
| UX-01 | **"Excluir grupo/canal" foi substituído por "Arquivar"**. Arquivar bloqueia novas mensagens, mantém o histórico legível para os participantes e pode ser desfeito. | Mensagens têm `on delete restrict` e a auditoria é imutável (RNF-005). Excluir destruiria evidências obrigatórias. |
| UX-02 | Conversa arquivada não aceita edição nem troca de participantes até ser reativada. | Evita mudanças "silenciosas" num histórico encerrado; tudo continua registrado. |
| UX-03 | "Quem pode publicar" existe **somente em canais**: *Todos os participantes* ou *Somente Administradores*. | O prompt pedia isso para canais "caso o modelo comporte". O modelo só tem o papel global de Administrador, então não foi criado um papel novo. |
| UX-04 | O cadastro iniciado em **Nova conversa** volta ao fluxo e oferece "Iniciar conversa com …" logo após o sucesso. | Critério de aceite: cadastrar e continuar até a conversa sem navegação desnecessária. |
| UX-05 | Formulários e gestão usam telas próprias com botão Voltar (`/grupos/novo`, `/canais/novo`, `/…/[id]/detalhes`), sem modais aninhados. Modais ficaram só para confirmações. | Pedido de evitar modais excessivos e manter navegação previsível no celular. |
| UX-06 | Atalho "Ver mensagens na auditoria" só **pré-preenche** o filtro; a consulta é disparada pelo Administrador. | Cada consulta à auditoria é registrada (RNF-004); não deve acontecer sem ação explícita. |
| UX-07 | O Administrador continua **sem** ler conversas 1:1 alheias pela interface comum; detalhes de 1:1 só aparecem para quem participa. | Regra de segurança existente (RLS). |

## Pendentes — precisam de decisão do PO / Tech Lead

| ID | Questão | Situação atual |
| --- | --- | --- |
| PD-UX-01 | Haverá **papéis por grupo/canal** (moderador, dono, só leitura por pessoa)? | Não implementado. "Gerenciar permissões de participantes" hoje = adicionar/remover e, para Convidados, as permissões globais em `/admin/permissoes`. |
| PD-UX-02 | É necessária **exclusão definitiva** de grupo/canal (ex.: criado por engano, sem mensagens)? Quem aprova e o que acontece com a auditoria? | Não implementado; somente arquivamento. |
| PD-UX-03 | Restrição de publicação também em **grupos**? | Bloqueada no banco (`conversations_posting_policy_scope`) até haver regra. |
| PD-UX-04 | Participantes devem ser **avisados** quando forem removidos ou quando a conversa for arquivada? | Hoje a mudança aparece na lista/cabeçalho; não há aviso dedicado. |
| PD-UX-05 | Conversas arquivadas devem **sair da lista** dos participantes depois de um prazo? | Ficam numa seção recolhível "Arquivados". |

## Banco de dados

- Migração aditiva `supabase/migrations/20261128000009_conversation_management.sql`.
- Reversão manual: `supabase/rollbacks/20261128000009_conversation_management_down.sql` (testada: reverte e reaplica sem perda de mensagens).
- **Ainda não aplicada no Supabase do TeamTalk** — esta sessão não tem acesso ao projeto `xjkfqeaspvrhfczsiixj`. Aplicar pelo SQL Editor, após revisão do Backend, **antes** de validar o Preview. Sem a migração, o Preview mostra as telas novas, mas as RPCs de edição/arquivamento retornam erro.
