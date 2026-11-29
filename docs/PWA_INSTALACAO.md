# TeamTalk — instalação como PWA

## Estado técnico
O projeto já possui `src/app/manifest.ts`, ícones 192/512/maskable, `public/sw.js`, tela offline e cadastro do Service Worker em `AppProviders.tsx`.
O fluxo `/instalar` oferece instalação nativa quando o navegador emite `beforeinstallprompt` e instruções quando não emite. A instalação não exige Google Play nem App Store.

## Guia para colaboradores
- **Android (Chrome)**: abra o endereço oficial HTTPS do TeamTalk, acesse `/instalar`, escolha **Instalar TeamTalk**, se disponível; caso contrário, use o menu ⋮ → **Instalar aplicativo / Adicionar à tela inicial**.
- **iPhone/iPad (Safari)**: abra o endereço oficial no Safari → Compartilhar → **Adicionar à Tela de Início** → Adicionar. No iOS não existe prompt JavaScript de instalação.
- **Desktop (Chrome/Edge)**: abra `/instalar` e use Instalar TeamTalk ou o ícone de instalação na barra de endereço.
- Depois da instalação, faça login com as credenciais criadas pelo administrador do TeamTalk. Usuários finais **não** precisam de contas GitHub/Vercel/Supabase.

## Segurança e limitações
- PWA depende de HTTPS e da disponibilidade de manifest/service worker/ícones no **mesmo domínio**. O domínio de Preview pode exigir login da Vercel; a instalação definitiva deve ocorrer no endereço oficial, após as aprovações de PR e o deploy de produção.
- O Service Worker só guarda ícones e uma página offline; **não** guarda respostas autenticadas, mensagens nem anexos.
- **Sem conexão**: o usuário vê uma tela offline; enviar ou consultar mensagens não funciona.
- **Push com o aplicativo fechado**: o service worker tem apenas os handlers; **assinaturas e envios VAPID ainda não foram implementados**. PWA instalável não equivale a notificações push prontas.
- O sistema deve ser testado em ao menos um Android real e um iPhone real, além de desktop, antes de distribuir oficialmente.
- A aba PWA/instalação é independente da migração de gestão de conversas do PR #27, que continua pendente no Supabase real.

## Verificação
1. Abrir `/manifest.webmanifest`, `/sw.js`, `/icons/icon-192.png` e `/offline.html` no mesmo domínio HTTPS e confirmar respostas HTTP 200.
2. Abrir `/instalar`; confirmar CTA nativo ou instruções por plataforma.
3. Instalar e abrir em janela standalone. Testar login, fechamento/reabertura e transição offline.
4. Confirmar que nenhuma resposta da API e nenhum conteúdo de mensagem é persistido em Cache Storage pelo service worker.
