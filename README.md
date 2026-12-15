# Nexo Assist

Agent de atendimento do service desk de TI da Nexo: o funcionário descreve o problema num chat e o agent decide se responde uma dúvida, consulta ou atualiza um chamado, abre um chamado novo ou chama um analista.

> Projeto em construção. As principais decisões, com o porquê de cada uma, serão consolidadas neste README.

## Como rodar

Pré-requisitos: Node.js 22.12+ (recomendado 24, ver `.nvmrc`) e o corepack, que já vem com o Node.

```bash
corepack enable
pnpm install
cp .env.example .env
pnpm dev
```

O `pnpm dev` sobe a interface em http://localhost:3000 e o serviço de chamados em http://localhost:4000. Na primeira subida, o serviço cria o banco SQLite em `apps/tickets-service/data/` e o popula com os dados de exemplo. As datas dos dados de exemplo são relativas ao dia em que são criados ("vencido", "resolvido há 3 dias"), então rode `pnpm db:seed` antes de uma demonstração para recriá-los.

Abra http://localhost:3000 e entre com um dos usuários de exemplo. **Qualquer senha funciona.**

| E-mail                       | Papel       | Observação                                                   |
| ---------------------------- | ----------- | ------------------------------------------------------------ |
| `ana.souza@nexo.com.br`      | Funcionária | Financeiro, Windows 11; 3 chamados abertos (um vencido)      |
| `carla.mendes@nexo.com.br`   | Funcionária | Comercial, Windows 10; chamado do SAP resolvido há 4 dias    |
| `bruno.tavares@nexo.com.br`  | Funcionário | Operações; chamado resolvido há 10 dias (fora da reabertura) |
| `diego.ramos@nexo.com.br`    | Funcionário | Marketing, macOS                                             |
| `elisa.prado@nexo.com.br`    | Funcionária | Recursos Humanos, Windows 10                                 |
| `fabio.nunes@nexo.com.br`    | Funcionário | Jurídico                                                     |
| `gabriela.rocha@nexo.com.br` | Funcionária | Logística                                                    |
| `rafael.lima@nexo.com.br`    | Analista N2 | Console do analista                                          |
| `juliana.costa@nexo.com.br`  | Analista N1 | Console do analista                                          |

A página de componentes de interface fica em http://localhost:3000/dev/ui (só em desenvolvimento).

O agent usa o Gemini (plano gratuito). Crie uma chave em https://aistudio.google.com/apikey e coloque-a em `GOOGLE_GENERATIVE_AI_API_KEY` no `.env`. O modelo padrão é o `google/gemini-3.5-flash-lite` e pode ser trocado em `NEXO_AGENT_MODEL`.

O `.env.example` já vem com valores que funcionam localmente, inclusive a simulação do sistema de chamados instável (erros e indisponibilidades de alguns segundos). Para desligar a simulação, zere as variáveis `TICKETS_FAILURE_RATE`, `TICKETS_LOST_RESPONSE_RATE`, `TICKETS_LATENCY_MS` e `TICKETS_OUTAGE_EVERY_S`.

## Scripts

| Comando              | O que faz                                                                                   |
| -------------------- | ------------------------------------------------------------------------------------------- |
| `pnpm dev`           | Sobe todas as aplicações em modo de desenvolvimento                                         |
| `pnpm build`         | Gera o build de produção                                                                    |
| `pnpm check`         | Typecheck, lint e testes unitários de todos os pacotes                                      |
| `pnpm typecheck`     | Só a checagem de tipos                                                                      |
| `pnpm lint`          | Só o ESLint                                                                                 |
| `pnpm test`          | Só os testes unitários (Vitest)                                                             |
| `pnpm test:e2e`      | Testes de ponta a ponta (Playwright)                                                        |
| `pnpm format`        | Formata o código com Prettier                                                               |
| `pnpm format:check`  | Verifica a formatação sem alterar arquivos                                                  |
| `pnpm db:seed`       | Recria os chamados de exemplo no serviço de chamados                                        |
| `pnpm eval`          | Avalia as decisões do agent com o modelo real (`packages/agent/EVALS.md`)                   |
| `pnpm design:tokens` | Regenera os tokens de cor a partir do protótipo do Pencil (`docs/nexo.pen`, não versionado) |
| `pnpm design:specs`  | Gera as especificações de cada tela em `docs/design-specs/` a partir do protótipo           |

Antes do primeiro `pnpm test:e2e`, instale o navegador: `pnpm --filter @nexo/web exec playwright install chromium`.

## Estrutura

```
apps/web                 Interface (Next.js) e backend da interface
apps/tickets-service     Serviço de chamados simulado (Hono + SQLite), com falhas injetáveis
packages/agent           Agent (Mastra): ferramentas, protocolo de decisão, conversas e evals
packages/domain          Regras do service desk: prioridade, prazos úteis, reabertura, duplicidade
packages/tickets-client  Cliente do serviço de chamados: timeout, retry, idempotência, erros tipados
packages/help-center     Artigos da central de ajuda e busca
packages/config          Configurações compartilhadas de TypeScript e ESLint
tools/pen                Leitura do protótipo do Pencil: tokens e especificações das telas
```

## Principais decisões

As decisões, com contexto e alternativas avaliadas, serão consolidadas nesta seção.
