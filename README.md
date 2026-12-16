# Nexo Assist

Agent de atendimento do service desk de TI da Nexo: o funcionário descreve o problema num chat e o agent decide se responde uma dúvida, consulta ou atualiza um chamado, abre um chamado novo ou chama um analista.

## Como rodar

Pré-requisitos: Node.js 22.12+ (recomendado 24, ver `.nvmrc`) e o corepack, que já vem com o Node e instala a versão do pnpm fixada no projeto. Funciona em macOS, Linux e Windows (os comandos abaixo rodam no PowerShell; no Windows, o `corepack enable` pode pedir um terminal de administrador).

```bash
corepack enable
pnpm install
cp .env.example .env
pnpm dev
```

O `pnpm dev` sobe a interface em http://localhost:3000 e o serviço de chamados em http://localhost:4000. Na primeira subida, os dois bancos SQLite são criados sozinhos (`apps/web/data/` e `apps/tickets-service/data/`), e o de chamados recebe os dados de exemplo. As datas dos dados de exemplo são relativas ao dia em que são criados ("vencido", "resolvido há 3 dias"), então rode `pnpm db:seed` antes de uma demonstração para recriá-los.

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

**Chave do modelo.** O agent usa o Gemini (plano gratuito). Crie uma chave em https://aistudio.google.com/apikey e coloque-a em `GOOGLE_GENERATIVE_AI_API_KEY` no `.env`. O modelo padrão é o `google/gemini-3.5-flash-lite` e pode ser trocado em `NEXO_AGENT_MODEL`. Sem a chave, a aplicação sobe normalmente, avisa no terminal e o chat explica o que configurar; login, console do analista e "Falar com um analista" funcionam sem o modelo.

**Limites de uso** (no `.env`, com padrões que cabem na cota gratuita de 500 requisições por dia do Flash-Lite):

- `NEXO_DAILY_MODEL_TURNS`: turnos com o modelo por dia, somando todos os usuários (padrão 150; um turno faz de 2 a 3 requisições);
- `NEXO_MESSAGES_PER_MINUTE`: turnos com o modelo por funcionário por minuto (padrão 8);
- `NEXO_CLIENT_TURNS_PER_HOUR`: turnos com o modelo por visitante (hash do IP) por hora, somando as contas de exemplo (padrão 40).

O `.env.example` já vem com valores que funcionam localmente, inclusive a simulação do sistema de chamados instável (erros e indisponibilidades de alguns segundos). Para desligar a simulação, zere as variáveis `TICKETS_FAILURE_RATE`, `TICKETS_LOST_RESPONSE_RATE`, `TICKETS_LATENCY_MS` e `TICKETS_OUTAGE_EVERY_S`.

### Roteiro para testar as histórias

| História                                         | Como testar                                                                                                                                                                       |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tirar uma dúvida sem abrir chamado               | Elisa: "Minha VPN está dando erro 809" (artigo vale para o Windows 10 dela). Ana, com Windows 11, recebe a explicação de que o artigo não vale e segue para chamado.              |
| Saber como está um chamado, sem lembrar o número | Ana: "Como está meu chamado?" → lista para escolher → INC-20311 aparece com prazo vencido e a oferta "Falar com um analista".                                                     |
| Complementar um chamado aberto                   | Ana: "Quero acrescentar no chamado do notebook lento que agora ele desliga sozinho" → rascunho de complemento → Confirmar.                                                        |
| Abrir um chamado conversando                     | Fábio: "Meu notebook não liga desde hoje de manhã" → perguntas com opções (quem é afetado, urgência) → rascunho com prioridade e prazo → Confirmar, Editar ou Cancelar.           |
| Falar com um analista / caso grave               | Qualquer funcionário: "Quero falar com um analista". Bruno: "O sistema de pedidos caiu para toda a equipe de Operações" → rascunho crítico → ao confirmar, vai para o N2.         |
| Voltar outro dia                                 | Saia e entre de novo, ou reinicie o `pnpm dev`: a conversa, o estado e o contador continuam.                                                                                      |
| Reabrir um chamado resolvido                     | Carla: "O SAP bloqueou meu usuário de novo" → reabertura do INC-20150 (resolvido há 4 dias). Bruno, com chamado resolvido há 10 dias, recebe um chamado novo.                     |
| Console do analista                              | Rafael (N2) ou Juliana (N1): fila "Para você", resumo da transferência, Assumir (o agent pausa), responder, Devolver ao agent ou Encerrar, painel com os chamados do funcionário. |

Em cada resposta do agent, "detalhes" mostra o que ele entendeu, o que fez, com que segurança e por quê.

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

Antes do primeiro `pnpm test:e2e`, instale o navegador: `pnpm --filter @nexo/web exec playwright install chromium`. Os testes sobem um build de produção nas portas 3100 e 4100, com bancos próprios, sem mexer nos dados do `pnpm dev`. Os testes do chat com o modelo real só rodam com `GOOGLE_GENERATIVE_AI_API_KEY` definida.

Os comandos `design:tokens` e `design:specs` só servem para quem tem o arquivo do Pencil, que não faz parte do repositório; o resultado deles (`apps/web/src/styles/tokens.css`) já está versionado, então ninguém precisa rodá-los para usar ou alterar o projeto.

## Deploy

O deploy é opcional no desafio e não foi publicado. O código já está preparado para isso: o serviço de chamados tem uma entrada serverless (`apps/tickets-service/src/index.ts`, que abre o banco na primeira requisição); os dois bancos aceitam uma URL `libsql://` do Turso, com as migrações aplicadas por `pnpm db:migrate` como passo do deploy; e, na Vercel, as aplicações recusam subir com banco em arquivo ou com o serviço em `localhost`. Os limites de uso acima são a proteção contra abuso e custo.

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

## Arquitetura

```mermaid
flowchart LR
  subgraph Navegador
    Chat["Chat do funcionário"]
    Console["Console do analista"]
  end
  subgraph web["apps/web (Next.js)"]
    Pages["Páginas e route handlers<br/>/api/chat (SSE) · /api/console"]
    Auth["Sessão em cookie assinado"]
  end
  subgraph agentpkg["packages/agent"]
    Assistant["Orquestrador<br/>guardrails, ações sem o modelo"]
    Agent["Agent Mastra + 9 ferramentas"]
    Store[("Banco das conversas<br/>libSQL")]
  end
  LLM[["Gemini 3.5 Flash-Lite"]]
  Tickets["apps/tickets-service<br/>(legado simulado, instável)"]
  TicketsDB[("Banco de chamados")]
  Domain["packages/domain<br/>regras do Anexo A"]
  Help["packages/help-center"]

  Chat --> Pages
  Console --> Pages
  Pages --> Auth
  Pages --> Assistant
  Assistant --> Agent
  Assistant --> Store
  Agent --> LLM
  Agent --> Domain
  Agent --> Help
  Assistant -- "tickets-client: timeout, retry, idempotência" --> Tickets
  Tickets --> TicketsDB
```

- **Separação.** Interface (`apps/web`), agent (`packages/agent`) e serviço de chamados (`apps/tickets-service`, um processo HTTP separado) não se conhecem por dentro. O agent fala com o legado só pelo `packages/tickets-client`.
- **Persistência.** Conversas, mensagens (em partes estruturadas: texto, opções, card de chamado, lista, rascunho, aviso), decisões de cada turno, eventos e rascunhos ficam no banco do app. Chamados ficam no banco do serviço de chamados. Os dois são SQLite locais (libSQL) e usam o mesmo código para rodar no Turso. Tudo sobrevive a um reinício.
- **Tempo real.** A resposta do agent chega por streaming (SSE) na própria requisição, com a trilha de passos aparecendo enquanto ele trabalha. O que acontece entre pessoas (analista assumiu, mensagem do analista, devolução) chega por consulta a cada 3 s, que funciona igual em várias instâncias serverless.
- **Estado da conversa.** `agent → aguardando_atendente → com_analista → agent | encerrada`. Fora do estado `agent` o servidor não chama o modelo: a regra é aplicada no código, não no prompt.

## Como o agent decide

1. A mensagem do funcionário chega ao orquestrador, que confere os guardrails:
   - a sessão;
   - o limite de 30 mensagens da conversa;
   - o estado da conversa;
   - a trava de um turno por vez;
   - o ritmo do funcionário (turnos com o modelo por minuto) e o teto diário de turnos com o modelo. Mensagens enviadas ao analista têm limite próprio.
2. O agent recebe as instruções (regras do Anexo A em linguagem simples), um bloco de contexto confiável e as últimas 14 mensagens. O contexto traz quem é o funcionário, o computador e o sistema dele, o horário do service desk, as mensagens usadas e o rascunho pendente. As últimas mensagens vêm com um resumo do que cada resposta mostrou e consultou.
3. O modelo registra o que entendeu (`registrar_entendimento`: intenção, entendimento, certeza alta, média ou baixa e justificativa) e chama as ferramentas de que precisa, em paralelo quando são independentes:

   | Ferramenta                                   | O que faz (as regras rodam no código)                                                                                                                             |
   | -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
   | `buscar_central_de_ajuda`                    | Busca artigos e diz se valem para o computador do funcionário (o do erro 809 vale só para Windows 10)                                                             |
   | `listar_meus_chamados` / `consultar_chamado` | Só os chamados do próprio funcionário; o de outra pessoa volta como "não encontrado". Calcula o prazo e, se venceu, anexa a oferta "Falar com um analista"        |
   | `montar_rascunho`                            | Confere duplicidade, classifica a prioridade (impacto × urgência), calcula o prazo em horas úteis e monta o rascunho. Recusa se já existe chamado aberto parecido |
   | `propor_complemento` / `propor_reabertura`   | Prepara a atualização de um chamado aberto ou a reabertura de um resolvido há até 7 dias                                                                          |
   | `perguntar_com_opcoes`                       | Mostra uma pergunta com respostas de um clique                                                                                                                    |
   | `transferir_para_analista`                   | Põe a conversa na fila (N1 ou N2) com o resumo do caso e um prazo de resposta; o agent fica em silêncio                                                           |

4. O orquestrador monta a resposta a partir do que as ferramentas fizeram e grava o **registro de decisão** do turno. A ação registrada é a que de fato aconteceu, e não o que o modelo diz ter feito.
5. Confirmar, editar ou cancelar um rascunho, escolher uma opção que não precisa do modelo ("Falar com um analista", "Não, obrigado") e pedir um analista são **ações estruturadas**. O servidor as executa sem passar pelo modelo, com a chave de idempotência do rascunho: um duplo clique não cria dois chamados, e o modelo nunca confirma sozinho. Um chamado crítico confirmado chama um analista na hora.

**Quando o agent chama um analista:** quando o funcionário pede; quando ele aceita a oferta num chamado vencido; quando um chamado crítico é confirmado; ou quando o agent está sem segurança. Com confiança abaixo de 0,5, o agent primeiro pergunta; se continuar inseguro no turno seguinte, ou se não tiver o que perguntar, o servidor transfere com o motivo "Agent pediu ajuda".

**Transparência.** Acima de cada resposta aparece a trilha de ações ("consultou seus chamados", "classificou a prioridade", "consultou o SLA", "montou o rascunho"). Um clique abre o detalhe:

- o que o agent entendeu e o que fez;
- a certeza (alta, média ou baixa) e o porquê;
- as regras do Anexo A aplicadas;
- cada passo com o resultado, a duração e as novas tentativas no sistema legado;
- o modelo, os tokens, o custo e a latência.

O console do analista mostra o mesmo registro, com os nomes técnicos das ferramentas e as entradas.

**Console do analista.** Filas (Todas, Para você, Com o agent, Minhas), com "Para você" filtrado pela equipe do analista e os prazos mais próximos no topo; status por conversa ("Caso crítico · contato em 12 min", "Agent pediu ajuda", "Resolvida pelo agent"); presença, "digitando…" e mensagens sem resposta; resumo da transferência (motivo, funcionário e computador, pedido atual, últimas mensagens, chamados envolvidos); e o painel "Chamados de {nome}" com os chamados da conversa e os demais.

## Como a qualidade foi garantida

- **Regras como código testado.**
  - Prioridade, prazos úteis (virada de dia, sexta → segunda, fora do horário), vencimento, janela de reabertura, duplicidade e máquina de estados ficam em funções puras, com testes unitários.
  - O serviço de chamados tem testes de contrato, privacidade (o chamado de outro funcionário dá 404) e idempotência sob falhas.
  - O cliente tem testes de retry com backoff.
- **Agent com modelo roteirizado (`pnpm test`).** Cobre:
  - o protocolo de decisão;
  - a confirmação, que cria uma vez só e sem chamar o modelo;
  - o legado fora do ar, com o rascunho preservado;
  - a transferência, que silencia o agent;
  - a privacidade;
  - a oferta para chamado vencido;
  - a confiança baixa;
  - o limite de 30 mensagens, sem contar cliques;
  - a concorrência (uma conversa aberta por funcionário, a trava do turno);
  - o console do analista.
- **Avaliação com o modelo real (`pnpm eval`).** São 36 conversas sobre os dados de exemplo, com relógio fixo. Cada uma confere:
  - intenção, ação, ferramentas e regras;
  - o rascunho (tipo, categoria, prioridade);
  - o estado da conversa e o motivo da transferência;
  - o que a resposta pode ou não pode citar.

  Em todos os passos, o runner compara os chamados antes e depois: qualquer criação ou alteração sem confirmação reprova o cenário. O relatório completo está em [`packages/agent/EVALS.md`](packages/agent/EVALS.md). Última execução completa: **32 de 36 cenários (89%)**, **nenhuma alteração sem confirmação**, latência média de 8 s por turno e cerca de 7,7 mil tokens de entrada e 240 de saída por turno. As falhas eram de condução (o agent perguntava de novo o que a mensagem já dizia, ou sugeria um artigo antes de olhar os chamados quando o problema "voltou"); o prompt foi ajustado depois dessa execução.

- **Ponta a ponta (`pnpm test:e2e`).** Cobre:
  - login, perfil, papéis, sessão inválida, páginas de erro e cabeçalhos de segurança;
  - a transferência: o analista assume, os dois conversam, o analista devolve ao agent;
  - o encerramento, seguido de uma nova conversa, e o bloqueio do console para funcionários;
  - com o modelo real, quando há chave: pergunta à central de ajuda com o painel de detalhes, recarregar a página no meio do turno, ⌘↵ durante a edição de um rascunho e uma resposta perdida na rede recuperada sem reenviar.

## Modelo e custo

O PRD aceita qualquer provedor. A preferência do projeto foi custo zero:

- **Escolhido:** Gemini, no plano gratuito.
- **Testado e descartado:** o Gemini 3.5 Flash. O plano gratuito dele permite só 20 requisições por dia, e ele levava de 12 a 19 s por turno.
- **Padrão:** o **Gemini 3.5 Flash-Lite**, com raciocínio no nível baixo. Nos evals, um turno leva em média de 6 a 8 s (cerca de 7,6 mil tokens de entrada), e os turnos com várias ferramentas chegam a 15 s. O texto chega em streaming, e a interface mostra os passos enquanto o turno roda. Instruções e ferramentas (cerca de 3 mil tokens por chamada) ficam num prefixo fixo, e o contexto que muda a cada turno vai na última mensagem, para aproveitar o cache de prompt do Gemini; os tokens vindos do cache aparecem no painel de detalhes.
- **Troca de modelo:** basta uma variável (`NEXO_AGENT_MODEL`), graças ao roteador de modelos do Mastra.
- **Reserva:** opcional, em `NEXO_AGENT_FALLBACK_MODEL` (por exemplo, `groq/llama-3.3-70b-versatile` com `GROQ_API_KEY`). Sem reserva configurada, uma chamada que trava passa do tempo-limite e é repetida no próprio modelo.

**Custo por conversa.** No plano gratuito, zero. Pelo preço pago do Flash-Lite (US$ 0,30 por milhão de tokens de entrada e US$ 2,50 por milhão de saída, valores de agregadores em dez/2026), um turno custa cerca de **US$ 0,003**. Uma conversa típica, de 3 a 5 turnos com o modelo, sai por cerca de US$ 0,01. O limite de 30 mensagens conta só o que o funcionário digita; cliques em opções também chamam o modelo, então o teto que vale para o custo é o diário: 150 turnos, cerca de US$ 0,45 por dia no plano pago.

Como o custo é contido:

- ações de interface não chamam o modelo;
- o histórico é limitado (14 mensagens, com os passos resumidos só nas 3 últimas respostas);
- as consultas ao legado são memorizadas no turno;
- a busca na central de ajuda é local (MiniSearch), sem embeddings.

## Principais decisões

- **Serviço de chamados como processo HTTP separado, com falhas injetáveis.** Cumpre o "separado do agent" ao pé da letra e permite simular o legado instável:
  - 503 aleatório;
  - janelas de indisponibilidade com `Retry-After`;
  - respostas perdidas depois de gravar.

  O cliente tem timeout, retry com backoff e jitter e chave de idempotência em toda escrita, então um retry nunca duplica um chamado.

- **Regras do service desk em código, fora do modelo.** O LLM interpreta e conduz; o código aplica:
  - prioridade (impacto × urgência; um incidente nunca é "baixa");
  - prazos em horas úteis (seg a sex, 8h às 18h; crítico em 1 hora corrida);
  - vencimento;
  - reabertura em até 7 dias;
  - duplicidade e privacidade.
- **Identidade vinda da sessão.** As ferramentas leem o funcionário do contexto do turno (`RequestContext` do Mastra), nunca de um argumento do modelo. O serviço de chamados também filtra por dono.
- **Rascunho e confirmação para tudo que cria ou altera chamado.** Criar, complementar e reabrir passam por um rascunho com Confirmar (⌘↵), Editar (inline) e Cancelar.
- **Limite de 30 mensagens por conversa.** Por "sessão" entendemos a conversa com o agent:
  - sair e entrar não zera o contador;
  - cliques em opções não contam;
  - a mensagem só conta quando o agent responde.

  Ao atingir o limite, a interface mostra "Limite atingido, inicie uma nova sessão!", com as ações "Nova conversa" e "Falar com um analista".

- **Sessão em cookie assinado (JWT HS256, `httpOnly`).** "Manter conectado" vale 30 dias; sem a opção, a sessão termina com o navegador. A autorização é feita em duas camadas: o proxy do Next e as checagens em cada página e ação.
- **Interface fiel ao protótipo.** Os tokens de cor são gerados do arquivo do Pencil, e as medidas das telas foram extraídas dele.
- **Fila por equipe, com prazo em horário útil.** "Para você" mostra a fila da equipe do analista (o N2 também cobre o N1), com os casos mais próximos do prazo no topo. O prazo para um analista falar com o funcionário conta só o expediente, menos no caso crítico, que corre 24 h como o SLA.
- **O funcionário vê só o que é dele.** O resumo interno da transferência, o motivo e as entradas técnicas das ferramentas ficam no console do analista.
- **Sem a memória do Mastra.** As conversas já ficam no banco do app; o histórico enviado ao modelo é montado a partir dele.

## Trade-offs

- **Atualização a cada 3 s, sem WebSocket ou pub/sub.** Funciona em serverless e é simples, ao custo de alguns segundos de atraso e de requisições periódicas. Em escala, um pub/sub dedicado.
- **O modelo pode variar.** As regras em código e os guardrails garantem o que não pode falhar. A condução da conversa às vezes oscila: perguntar a urgência antes do rascunho, por exemplo. Os evals medem isso, mas não eliminam a variação.
- **Efeitos das ferramentas acontecem durante o turno.** Um rascunho ou uma transferência é gravado quando a ferramenta roda; se o modelo falhar depois, o que foi feito aparece na resposta, mas não é desfeito.
- **Diretório de funcionários estático** (dados de exemplo), aceitando qualquer senha, como pede o PRD.

## O que faria com mais tempo

- **Deploy** com o que já está preparado (Vercel e Turso) e um pub/sub para o tempo real entre pessoas, no lugar da consulta a cada 3 s.
- **Histórico do modelo em mensagens nativas de ferramenta**, em vez das anotações entre colchetes.
- **Ações do agent preparadas e aplicadas só no fim do turno**, para que uma falha do modelo não deixe efeito parcial.
- **Interface responsiva**: os protótipos são só desktop, e as telas seguem as larguras deles.
- **Mais cenários nos evals**, rodando a cada mudança de prompt, com a variação entre execuções medida.
