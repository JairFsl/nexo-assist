# Nexo Assist

Agent de atendimento do service desk de TI da Nexo: o funcionário descreve o problema num chat e o agent decide se responde uma dúvida, consulta ou atualiza um chamado, abre um chamado novo ou chama um analista.

> Projeto em construção. O plano de execução está em [`docs/PLANO_DE_EXECUCAO.md`](docs/PLANO_DE_EXECUCAO.md) e as decisões, com o porquê de cada uma, em [`docs/DECISOES.md`](docs/DECISOES.md).

## Como rodar

Pré-requisitos: Node.js 22.12+ (recomendado 24, ver `.nvmrc`) e o corepack, que já vem com o Node.

```bash
corepack enable
pnpm install
pnpm dev
```

Por enquanto só existe a página de componentes de interface, em http://localhost:3000/dev/ui (disponível apenas em desenvolvimento). A tela de login, em http://localhost:3000, chega na fase 2.

## Scripts

| Comando              | O que faz                                                         |
| -------------------- | ----------------------------------------------------------------- |
| `pnpm dev`           | Sobe todas as aplicações em modo de desenvolvimento               |
| `pnpm build`         | Gera o build de produção                                          |
| `pnpm check`         | Typecheck, lint e testes unitários de todos os pacotes            |
| `pnpm typecheck`     | Só a checagem de tipos                                            |
| `pnpm lint`          | Só o ESLint                                                       |
| `pnpm test`          | Só os testes unitários (Vitest)                                   |
| `pnpm test:e2e`      | Testes de ponta a ponta (Playwright)                              |
| `pnpm format`        | Formata o código com Prettier                                     |
| `pnpm format:check`  | Verifica a formatação sem alterar arquivos                        |
| `pnpm design:tokens` | Regenera os tokens de cor a partir do protótipo (`docs/nexo.pen`) |
| `pnpm design:specs`  | Regenera as especificações de cada tela em `docs/design-specs/`   |

Antes do primeiro `pnpm test:e2e`, instale o navegador: `pnpm --filter @nexo/web exec playwright install chromium`.

## Estrutura

```
apps/web          Interface (Next.js) e backend da interface
packages/config   Configurações compartilhadas de TypeScript e ESLint
tools/pen         Leitura do protótipo do Pencil: tokens e especificações das telas
docs/             PRD, protótipo, plano, decisões e especificações das telas
```

## Principais decisões

O registro completo, com contexto e alternativas avaliadas, está em [`docs/DECISOES.md`](docs/DECISOES.md).
