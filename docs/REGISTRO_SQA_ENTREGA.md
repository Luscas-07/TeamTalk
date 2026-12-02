# Registro de SQA — Entrega A3

## Versões e ambientes

- **Branch das verificações automatizadas:** `main`
- **Commit das verificações automatizadas:** `6a58b34`
- **Ambiente das verificações automatizadas:** local
- **Ambiente dos testes manuais:** site do TeamTalk hospedado na Vercel
- **URL testada:** [TeamTalk](https://teamtalk-seven.vercel.app/login)
- **Data:** 01/12/2026

## Verificações automatizadas

| Verificação | Resultado | Observação |
|---|---|---|
| `npm run lint` | Passou | Sem erros; um aviso de variável não usada em `demo-api.ts`. |
| `npm run typecheck` | Passou | Sem erros. |
| `npm test` | Passou | 6 testes passaram. |
| `npm run build` | Passou | Build concluído; 26 rotas geradas. |
| Instalação de dependências | Alerta | npm reportou uma vulnerabilidade crítica. `npm audit fix` não foi executado. |

## Testes manuais

| Cenário | Resultado | Resultado observado |
|---|---|---|
| Login | Passou | O login funcionou. |
| Conversa entre usuários | Passou | A conversa funcionou. |
| Acesso por usuário que não participa da conversa | Passou | O usuário de fora não teve acesso à conversa. |

## Conclusão

As verificações automatizadas passaram no commit `6a58b34`.
Nos testes manuais realizados, o login e a conversa funcionaram, e o acesso de um usuário que não participava da conversa foi bloqueado, conforme esperado.