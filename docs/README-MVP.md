# TeamTalk

### Comunicação que conecta. Colaboração que transforma.

O **TeamTalk** é um projeto de aplicativo mobile voltado à comunicação interna e à colaboração empresarial, desenvolvido com o objetivo de conectar colaboradores, equipes e departamentos em um ambiente digital integrado.

A plataforma busca simplificar a troca de informações, centralizar a comunicação corporativa e contribuir para uma rotina de trabalho mais organizada, colaborativa e produtiva.

> **Status:** Em desenvolvimento  
> **Categoria:** Comunicação e colaboração corporativa  
> **Plataforma:** Mobile  
> **Contexto:** Projeto acadêmico A3 — Engenharia de Software

---

## 🎯 Objetivo

Desenvolver uma solução de comunicação interna que facilite a interação entre os colaboradores de uma organização, oferecendo uma experiência moderna, intuitiva e acessível.

O projeto tem como princípios:

- Simplicidade e facilidade de utilização.
- Comunicação rápida e organizada.
- Integração entre equipes e departamentos.
- Segurança e controle de acesso.
- Escalabilidade e evolução contínua.

## 📱 Funcionalidades planejadas

- **Autenticação:** acesso individual de colaboradores.
- **Mensagens privadas:** comunicação direta entre usuários.
- **Conversas em grupo:** interação entre equipes.
- **Canais corporativos:** organização da comunicação por departamentos ou assuntos.
- **Notificações:** acompanhamento de novas mensagens e comunicados.
- **Gestão de usuários:** administração de colaboradores e permissões.
- **Compartilhamento de arquivos:** troca de documentos e informações.

As funcionalidades serão desenvolvidas progressivamente, conforme a evolução do projeto.

## 🏗️ Arquitetura e tecnologias

O TeamTalk será estruturado com foco na separação de responsabilidades, manutenção do código e possibilidade de expansão.

As tecnologias e decisões arquiteturais serão documentadas conforme sua definição e implementação.

**Stack proposta no PR de MVP** (aguardando validação do Tech Lead): Next.js 16 + TypeScript + Tailwind CSS (PWA) na Vercel; Supabase (PostgreSQL com RLS, Auth, Realtime e Storage); GitHub Actions para CI. Detalhes em [docs/ARQUITETURA.md](docs/ARQUITETURA.md).

## 🚀 Etapas de desenvolvimento

- [x] Definição da proposta e identidade do projeto.
- [x] Criação do repositório no GitHub.
- [ ] Definição da arquitetura.
- [ ] Configuração do ambiente de desenvolvimento.
- [ ] Implementação da autenticação.
- [ ] Desenvolvimento da interface mobile.
- [ ] Implementação das mensagens em tempo real.
- [ ] Gestão de equipes e canais.
- [ ] Testes e validações.
- [ ] Documentação e entrega da primeira versão funcional.

## 🔐 Segurança

O desenvolvimento deverá considerar boas práticas de segurança, incluindo autenticação, autorização, proteção de dados e controle de acesso às informações corporativas.

## 📚 Contexto acadêmico

O TeamTalk foi idealizado como parte do projeto A3 da disciplina de Engenharia de Software.

Além de atender aos objetivos acadêmicos, o projeto busca proporcionar experiência prática em desenvolvimento de software, arquitetura de sistemas, integração de tecnologias e trabalho colaborativo.

## 🧭 Código do MVP

| Documento | Conteúdo |
| --- | --- |
| [docs/STATUS_IMPLEMENTACAO.md](docs/STATUS_IMPLEMENTACAO.md) | O que está implementado, testado, em protótipo ou pendente |
| [docs/ARQUITETURA.md](docs/ARQUITETURA.md) | Arquitetura, modelo de dados e fluxos |
| [docs/SETUP_SUPABASE_VERCEL.md](docs/SETUP_SUPABASE_VERCEL.md) | Configuração 100% online (Supabase, Vercel, primeiro Administrador) |
| [docs/SEGURANCA_E_PRIVACIDADE.md](docs/SEGURANCA_E_PRIVACIDADE.md) | Controles de segurança, riscos e pendências de LGPD |

**Scripts:** `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:db` e `npm run build` — todos executados automaticamente pelo GitHub Actions em cada Pull Request.

**Modo demonstração:** com `NEXT_PUBLIC_TT_DEMO_MODE=true` o app roda só com dados fictícios, sem Supabase, para apresentar as telas num Preview da Vercel.

## 📌 Status do projeto

O TeamTalk encontra-se em fase inicial de desenvolvimento. Novas funcionalidades, melhorias e atualizações serão incorporadas progressivamente.

---

**TeamTalk — Conectando pessoas, integrando equipes.**
