# TeamTalk — Configuração 100% online (Supabase + Vercel)

> Operações em ambientes reais exigem **autorização do Tech Lead** (AGENTS.md). Use um projeto Supabase de **desenvolvimento/preview**, nunca o de produção, para validar este PR.

## 1. Supabase (dashboard web)

1. Crie (ou escolha) um projeto em https://supabase.com/dashboard. Atenção: no plano gratuito, a organização pode ter limite de projetos ativos.
2. **SQL Editor** → execute, **nesta ordem**, o conteúdo de:
   1. `supabase/migrations/20261127000001_core_schema.sql`
   2. `supabase/migrations/20261127000002_audit.sql`
   3. `supabase/migrations/20261127000003_rpc.sql`
   4. `supabase/migrations/20261127000004_storage_realtime.sql`
   5. `supabase/migrations/20261127000005_restrict_attachment_rpc.sql`
   6. `supabase/migrations/20261127000006_provision_users_reliably.sql`
   7. `supabase/migrations/20261127000007_provision_profile_after_auth_metadata.sql`
   8. `supabase/migrations/20261127000008_first_login_password_rotation.sql`
   9. `supabase/migrations/20261127000009_user_lifecycle.sql`
   10. `supabase/migrations/20261127000010_deleted_message_quick_audit.sql`
   11. `supabase/migrations/20261128000009_conversation_management.sql`
   12. `supabase/migrations/20261128000010_block_inactive_message_deletion.sql`

   Antes de instalar em um projeto que já possua tabelas antigas do TeamTalk, avalie a migração de arquivamento `20261126000000_archive_legacy_backend.sql`; ela é específica para bases legadas. **Em projetos já migrados, não reaplique scripts manualmente**: consulte o histórico de migrations no Supabase.

   Alternativa: integração GitHub do Supabase (Branching), que aplica `supabase/migrations` a partir do repositório.
3. **Authentication → Sign In / Providers → Email**:
   - desative **Allow new users to sign up** (contas só pelo Administrador — RN-001);
   - defina **Minimum password length = 8** (RN-015).
4. **Primeiro Administrador (RN-013)** — feito pela equipe, sem gravar senha no repositório:
   1. **Authentication → Users → Add user → Create new user**: e-mail do Admin, senha forte, marque *Auto confirm*.
   2. **SQL Editor**:
      ```sql
      select public.bootstrap_first_admin('admin@exemplo.com', 'Nome do Administrador');
      ```
      A função só funciona se ainda não existir Administrador.
5. **Project Settings → API Keys**: copie a URL do projeto, a chave **publishable** e a chave **secret** (ou `service_role`).

## 2. Vercel (dashboard web)

1. **Add New → Project → Import** o repositório `Luscas-07/TeamTalk`.
2. **Environment Variables** (marque *Preview*; *Production* só com autorização):

   | Variável | Valor | Exposição |
   | --- | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | URL do projeto | navegador |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | chave publishable | navegador |
   | `SUPABASE_SECRET_KEY` | chave secret/service_role | **somente servidor** |
   | `NEXT_PUBLIC_TT_DEMO_MODE` | `false` | navegador |

3. Cada Pull Request gera um **Preview** com HTTPS. Não promova para produção sem aprovação.

### Preview de demonstração (sem Supabase)

Para apresentar as telas sem banco, crie um ambiente Preview com apenas `NEXT_PUBLIC_TT_DEMO_MODE=true`. A interface exibe uma faixa "Modo demonstração" e usa somente dados fictícios.

## 3. Verificação rápida após configurar

1. Entrar com o Admin → `/admin/usuarios/novo` → cadastrar um Colaborador e um Convidado.
2. Em outra janela anônima, entrar com o Colaborador → aceitar os termos → iniciar conversa com o Admin.
3. Enviar mensagens nos dois sentidos (devem aparecer sem recarregar).
4. Apagar uma mensagem → conferir em `/admin/auditoria` com "Somente apagadas".
5. Aba **Registro de acessos** → a consulta do passo 4 deve aparecer.
6. Aba **Integridade** → "Cadeia íntegra".
7. Registrar os resultados na Issue/PR (AGENTS.md, seção 6).

## 4. Testes do banco no GitHub Actions

`.github/workflows/ci.yml` aplica as migrações num PostgreSQL descartável do runner (com um stub do Supabase) e roda `supabase/tests/10_rls_tests.sql`. Nenhum segredo é usado.
