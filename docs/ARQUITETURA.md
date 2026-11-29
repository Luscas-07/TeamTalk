# TeamTalk — Arquitetura (proposta para revisão do Tech Lead)

## 1. Visão geral

```
Navegador / PWA (Android, iOS, desktop)
   │  HTTPS
   ▼
Vercel ── Next.js 16 (App Router, TypeScript, Tailwind CSS 4)
   │        • telas (componentes cliente)
   │        • proxy.ts: renova a sessão e redireciona rotas privadas
   │        • /api/admin/*: únicas rotas com a chave secreta (cadastro, senha, anexo auditado)
   ▼
Supabase
   • Auth (e-mail/senha, hash bcrypt)
   • PostgreSQL + RLS (toda autorização)
   • Realtime (postgres_changes filtrado por RLS)
   • Storage (bucket privado "attachments", 15 MB)
   • schema "audit" (não exposto pela API)
```

100% online: GitHub (código, Issues, Projects, Actions), Supabase e Vercel. Nenhum servidor local é necessário para usar ou implantar o sistema.

## 2. Estrutura de pastas

```
src/
  app/                       rotas (App Router)
    login/ termos/           telas públicas
    (app)/                   rotas privadas (AppShell: sessão + termos + navegação)
      conversas/ grupos/ canais/   lista + [id] (chat)
      notificacoes/ conta/
      admin/                 painel, usuarios, permissoes, conversas, auditoria
    api/admin/               rotas de servidor do Administrador
    manifest.ts              manifesto PWA
  components/
    brand/ ui/ shell/ conversations/ chat/ providers/
  lib/
    data/                    contrato TeamTalkApi + SupabaseApi + DemoApi
    i18n/                    pt-BR e en (mesmas chaves)
    supabase/                clientes browser/servidor/admin
supabase/
  migrations/                SQL versionado (aplicar em ordem)
  tests/                     stub do Supabase + testes de RLS/auditoria
public/                      ícones, service worker, página offline
```

## 3. Camada de dados

As telas dependem só da interface `TeamTalkApi` (`src/lib/data/api.ts`). Há duas implementações:

- **SupabaseApi** — integração real. Leituras com `supabase-js`, operações sensíveis por RPC.
- **DemoApi** — dados fictícios em memória, para apresentação. Ativada por `NEXT_PUBLIC_TT_DEMO_MODE=true`.

## 4. Modelo de dados

| Tabela | Finalidade |
| --- | --- |
| `profiles` | 1:1 com `auth.users`; nome, e-mail, perfil (`admin`/`collaborator`/`guest`), idioma, aceite dos termos |
| `guest_permissions` | iniciar 1:1, enviar anexos, ver histórico anterior |
| `terms_acceptances` | histórico de aceites (somente inserção) |
| `conversations` | `direct`, `group` ou `channel`; `direct_key` garante uma conversa 1:1 por par |
| `conversation_members` | participantes, data de entrada e última leitura |
| `messages` | texto/anexo; exclusão lógica (`deleted_at`), sem edição |
| `password_change_grants` | autorização de uso único para troca de senha pelo Admin |
| `audit.message_events` | eventos `created`/`deleted` com retrato do conteúdo e cadeia de hashes |
| `audit.access_log` | quem consultou a auditoria, quando, filtros e quantidade |
| `audit.admin_actions` | cadastros, trocas de senha, permissões, grupos/canais |

Participar de grupos e canais específicos (permissão do Convidado) é a própria associação em `conversation_members`, gerenciada pelo Administrador.

## 5. Fluxos principais

- **Cadastro (RF-001):** tela → `POST /api/admin/users` → servidor valida que quem chama é Admin → `auth.admin.createUser` com `app_metadata.tt_role` → gatilho cria o perfil e registra a ação.
- **Troca de senha (RF-003/RF-004):** servidor valida o Admin → `grant_password_change` (uso único, 60 s) → `auth.admin.updateUserById`. Qualquer outra troca de senha é recusada pelo gatilho no banco.
- **Mensagem (RF-008):** id gerado no cliente → mensagem aparece como "enviando" → INSERT com RLS → Realtime entrega aos participantes → em falha fica "não enviada" com **Reenviar** (idempotente pelo id).
- **Apagar (RF-014):** RPC `delete_message` limpa o conteúdo; o gatilho grava o original em `audit.message_events`.
- **Auditoria (RF-017/018):** só por RPCs que exigem Admin e gravam `audit.access_log`.

## 6. Interface

- **Mobile:** barra laranja com a logomarca, lista em tela cheia, barra inferior (Conversas, Grupos, Canais, Conta), botão flutuante de nova conversa, chat em largura total com campo fixo no rodapé. Sem barra lateral.
- **Desktop:** menu lateral + lista + área de mensagens.
- **Tokens:** paleta do prompt, com `#D63D1C` para botões e selos com texto branco (contraste AA). Tema escuro por variáveis CSS.
- **Estados:** carregando (esqueleto/spinner), erro com "Tentar novamente", vazio e sucesso em todas as telas com dados.
