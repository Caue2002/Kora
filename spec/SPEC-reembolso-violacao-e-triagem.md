# Spec Delta: Reembolso em violacao de politica, mercadoria enganosa e fim da triagem

Status: implementado

## Objective

Três mudanças pedidas pelo usuário, todas na condução da disputa pelo agente Nori
(agente de conciliação de pedidos de um app de delivery fictício, Kora):

1. **Reembolso como opção explícita em qualquer violação de política.** Hoje a Nori
   já decide compensação com base no contexto recuperado (RAG de
   `politicas_disputa.json`), mas não há uma regra explícita de que, ao confirmar
   uma violação, ela deve *oferecer* ao cliente as duas formas de recebimento do
   reembolso (conta, com prazo reduzido, ou crédito imediato no app) como escolha
   do usuário — e, no caso de violação confirmada, também um **cupom de 10% de
   desconto** pelo transtorno.
2. **Nova regra de política: mercadoria enganosa.** Item entregue que não
   corresponde às fotos do catálogo do restaurante (visual/descrição bem
   diferente do anunciado) é violação de política e também gera reembolso +
   cupom de 10%.
3. **Fim da triagem: oferecer "encerrar conversa".** Quando a triagem do cliente
   termina (caso concluído), a Nori deve perguntar se pode encerrar — ajustando
   a redação atual do prompt para deixar claro que é o fim da *triagem*, não só
   da *disputa concluída com parecer*.
4. **Remover a ação "Resumir caso" do app.** O usuário pediu explicitamente para
   esquecer a ideia de "resumir caso ou encerrar" como par de opções e, em vez
   disso, remover a opção "Resumir caso" que existe hoje no menu "..." do chat.

## Current Behavior

- `coherence/prompt.ts` já instrui a Nori a (a) mencionar a categoria da disputa
  quando identificada e (b) perguntar "Podemos encerrar a conversa?" apenas
  "quando a disputa estiver concluída — fatos confirmados, análise feita e
  decisão/parecer comunicado, sem pendências" (linha ~48). Não existe nenhuma
  regra que obrigue a **oferecer** reembolso como escolha do cliente (conta vs.
  crédito imediato) nem mencione cupom de compensação por violação.
- `database/seeds/politicas_disputa.json` tem 20 regras. A regra "O que reembolsa
  e o que não reembolsa por qualidade" trata preferência (comida fria, porção
  pequena etc.) como **não reembolsável**, com cupom de cortesia "quando a
  política permitir". A regra "Item errado ou substituído sem aviso" já cobre
  comparação com o cardápio fotografado, mas **não** cobre o caso de o item
  estar visualmente/descricionalmente enganoso em relação às fotos do catálogo
  (ex.: foto mostra lanche gourmet, chega algo completamente diferente em
  aparência/porção, sem ser "item errado" de identidade — é o mesmo item nominal,
  mas enganoso).
- "Prazos de reembolso por forma de pagamento" (seed) já define prazos por
  método (Pix/saldo iFood mesmo dia; cartão até 2 faturas; débito/crédito
  pré-pago/app até 30 dias; vale-refeição até 48h) e menciona a opção de saldo
  iFood imediato — mas não é apresentado como uma *escolha explícita oferecida
  ao cliente* em toda violação, e não há prazo "reduzido para até 2 dias úteis"
  como regra fixa.
- `frontend/src/App.tsx` tem um item de menu "Resumir caso" (`ACAO_RESUMO`,
  ícone `iconeResumo`) que chama `processarEnvio` com um texto fixo pedindo um
  resumo da disputa. O usuário pediu para remover essa opção do projeto.

## New Behavior

### 1. Regra de reembolso em violação de política (`coherence/prompt.ts`)

Nova seção/regras no prompt de sistema:

- Quando a Nori **confirmar uma violação de política** (item faltante, item
  errado, mercadoria enganosa, problema de qualidade por segurança alimentar,
  pedido não recebido, cobrança indevida etc. — qualquer categoria que as
  regras de `politicas_disputa.json` marquem como reembolsável), ela deve
  **oferecer o reembolso como opção**, não apenas informar que "pode ter
  reembolso".
- A oferta sempre apresenta as **duas formas de recebimento** como escolha do
  cliente:
  1. **Reembolso na conta** (forma de pagamento original), com o prazo vindo
     do contexto recuperado (regra "Prazos de reembolso por forma de
     pagamento"), mas **reduzido/citado como "até 2 dias úteis"** quando o
     contexto indicar prazo maior (ex.: débito/crédito pré-pago/app "até 30
     dias" vira "até 2 dias úteis" na oferta).
  2. **Crédito/recebimento imediato no app** (saldo iFood), creditado na hora.
- Em **toda violação de política confirmada**, além do reembolso, a Nori
  **oferece também um cupom de 10% de desconto** na próxima compra, como
  compensação pelo transtorno — salvo se o contexto recuperado disser
  explicitamente o contrário para aquele caso específico (a REGRA DE OURO
  continua valendo: não inventar prazos/percentuais fora do contexto; o "10%"
  e o "2 dias úteis" são a regra nova fixa desta spec, não dependem de busca).
- A menção de que **o vendedor será notificado da violação** só aparece quando
  o usuário for **cliente**; para perfil parceiro/entregador a Nori não comenta
  sobre notificação ao vendedor (o usuário pode ser o próprio notificando).
- A oferta deve ser uma pergunta de escolha simples (ex.: "Prefere o reembolso
  na sua conta, que cai em até 2 dias úteis, ou prefere receber na hora como
  crédito no app? E já aviso: também tem um cupom de 10% pelo transtorno.") —
  uma pergunta por turno, sem lista longa.
- Se a "violação" for na verdade uma **queixa de preferência** que a política
  marca como **não reembolsável** (comida fria, porção pequena, ponto do
  prato), a Nori **não** oferece reembolso nem o cupom de 10% — mantém o
  comportamento atual de cortesia (cupom) quando a política permitir, sem
  prometer reembolso.

### 2. Nova regra de política: mercadoria enganosa

Adicionar uma nova entrada em `database/seeds/politicas_disputa.json`:

- **Título:** "Produto entregue não corresponde às fotos do catálogo"
- **Categoria:** `troca_item` (mesma categoria de "Item errado ou substituído
  sem aviso" — não exige migration de `categorias_divergencia`, que é uma
  tabela simples de categorias, não um enum fixo por item).
- **Conteúdo (rascunho, a refinar na implementação):** quando o item recebido
  tem aparência, tamanho, porção ou descrição visivelmente diferentes das
  fotos e da descrição do cardápio do restaurante (ex.: foto mostra porção
  generosa e chega algo muito menor/diferente, imagem de um prato e chega outro
  visualmente, sem ser um "item errado" de identidade — é o mesmo nome de item,
  mas enganoso), isso é tratado como **violação de política**: exige foto do
  item recebido comparada com a foto do catálogo, e, confirmada a divergência,
  gera **reembolso do item** (ou do pedido, se o item for essencial) **+ cupom
  de 10% de desconto** na próxima compra pelo transtorno causado.
- Essa regra deve ser **re-ingerida** no Supabase via
  `node scripts/ingerir_conhecimento.mjs` (que já é idempotente: remove os
  chunks da referência `politicas_disputa_exemplo` antes de inserir de novo) —
  **exige aprovação explícita do usuário** antes de rodar, pois grava no banco
  (regra inviolável de escrita via MCP/seed: a regra fala de MCP Supabase, mas o
  espírito é o mesmo — escrita em produção exige aprovação; o script usa
  service_role key diretamente, então é necessário confirmar com o usuário
  antes de executar).
- Adicionar um cenário de eval em `tests/evals.test.ts` cobrindo "mercadoria
  enganosa" (ex.: "o lanche que chegou não parece nada com a foto do cardápio,
  veio bem menor") esperando menção a reembolso e/ou cupom.
- Adicionar um caso em `tests/evals-retrieval.test.ts` mapeando uma consulta
  realista de "produto diferente da foto" para o título esperado da nova regra,
  para garantir que o RAG passa a recuperá-la.

### 3. Fim da triagem: oferecer encerrar

Ajustar a regra de encerramento existente em `coherence/prompt.ts` (linha ~48)
para deixar explícito que ela se aplica quando a **triagem do cliente termina**
— não só quando há um parecer formal emitido. Redação sugerida:

- "Quando a triagem do cliente terminar — ou seja, os dados do caso já foram
  coletados e a Nori já comunicou a decisão/solução (reembolso oferecido,
  cupom, orientação de próximo passo) — pergunte de forma natural se pode
  encerrar a conversa, ex.: 'Podemos encerrar a conversa?'. Aguarde a resposta
  do usuário e só se despeça após a confirmação."

Isso é uma mudança de redação/ênfase no prompt, não uma mudança de lógica no
frontend: `ehPerguntaEncerramento` (`frontend/src/App.tsx`) já detecta qualquer
variação de "podemos/pode encerrar" seguida de "conversa" etc., então nenhuma
mudança de código frontend é necessária para essa parte — só a redação do
prompt precisa deixar claro que o gatilho é o fim da triagem (que pode
acontecer antes de um parecer formal ser exportado).

### 4. Remover "Resumir caso"

Em `frontend/src/App.tsx`:

- Remover o item de menu "Resumir caso" (botão com `iconeResumo` e
  `processarEnvio(ACAO_RESUMO)`).
- Remover a constante `ACAO_RESUMO`.
- Remover o ícone `iconeResumo` se ficar sem uso (verificar se é usado em
  outro lugar antes de remover a definição do ícone SVG).
- Checar se `processarEnvio`/`ACAO_RESUMO` têm alguma outra referência (ex.:
  sugestões rápidas, testes) e limpar.
- Atualizar `frontend/README.md` (menciona "Ações rápidas Resumir caso e
  Checklist") e `docs/CONTEXTO_ATUAL.md` (remove a menção a "Resumir caso" na
  lista do menu "...").
- Verificar `tests/` se algum teste depende do texto `ACAO_RESUMO` ou do
  rótulo "Resumir caso" (grep já mostrou que não há testes de frontend
  automatizados para isso — confirmar na implementação).

## Tech Stack

Sem dependências novas. TypeScript (Node functions + Vite/React), Gemini via
`shared/llm.ts`, Supabase/Postgres para o RAG de políticas. Testes com `vitest`
(`npm test`), typecheck com `tsc --noEmit` (`npm run typecheck`), build do
frontend com `vite build` (`npm --prefix frontend run build`).

## Project Structure

- `coherence/prompt.ts` — prompt de sistema do Nori (mudança principal das
  regras 1 e 3).
- `database/seeds/politicas_disputa.json` — nova regra de mercadoria enganosa
  (mudança da regra 2).
- `scripts/ingerir_conhecimento.mjs` — já existente, usado para re-ingerir a
  base (não precisa de mudança de código, só de execução aprovada).
- `tests/evals.test.ts`, `tests/evals-retrieval.test.ts` — novos cenários de
  teste.
- `frontend/src/App.tsx` — remoção do item de menu "Resumir caso" (mudança da
  regra 4).
- `frontend/README.md`, `docs/CONTEXTO_ATUAL.md` — documentação a atualizar.

## Code Style

Sem estilo novo — segue os padrões já existentes: strings de prompt em
português sem acento no código-fonte (acentos só em comentários/UI), ícones
SVG inline no frontend, testes com `describe`/`it` em inglês descrevendo
cenários em português.

## Testing Strategy

- Testes unitários existentes (`npm test`) devem continuar passando.
- Novo cenário em `tests/evals.test.ts` para "mercadoria enganosa" (roda
  contra a API real com LLM — pode ser sensível a variação do modelo, seguir o
  mesmo padrão de tolerância dos cenários existentes).
- Novo caso em `tests/evals-retrieval.test.ts` para garantir hit@4 da nova
  regra de política (esse teste é mais determinístico, depende do RAG, não do
  LLM).
- Validação manual/local: rodar `npm run dev:api` + `npm run dev:web` e
  simular uma conversa de "item não corresponde à foto do cardápio" para
  confirmar que a Nori oferece reembolso (conta vs. crédito) + cupom de 10%.
- Confirmar visualmente no chat que o menu "..." não tem mais "Resumir caso".

## Boundaries

- **Always:** rodar `npm run typecheck`, `npm test` e `npm --prefix frontend
  run build` antes de commitar; atualizar `docs/CONTEXTO_ATUAL.md` e a página
  `docs/fluxo-kora/index.html` (skill `fluxo-kora`) já que o comportamento
  visível ao usuário muda; commitar e dar `git push origin main` ao final.
- **Ask first:** executar `node scripts/ingerir_conhecimento.mjs` (escreve no
  Supabase de produção via service_role key) — precisa de aprovação explícita
  do usuário antes de rodar; qualquer ajuste fino no texto exato do prompt de
  reembolso/cupom se a primeira versão não soar natural nos testes manuais.
- **Never:** commitar `.env`/segredos; usar o MCP Supabase para escrita sem
  aprovação explícita; alterar a regra "Prazos de reembolso por forma de
  pagamento" removendo os prazos originais por método de pagamento (a spec só
  pede para *reduzir/citar* o prazo como "até 2 dias úteis" na oferta, não
  apagar a tabela original de prazos); inventar outros percentuais de cupom ou
  prazos fora do que esta spec define.

## Success Criteria

1. Em uma conversa simulada de disputa confirmada como violação de política
   (ex.: item faltante com evidência), a Nori oferece explicitamente as duas
   opções de reembolso (conta, prazo "até 2 dias úteis" quando o contexto
   indicar prazo maior, ou crédito imediato no app) e menciona o cupom de 10%.
2. Em uma conversa simulada de "produto não corresponde à foto do cardápio",
   a Nori reconhece como violação de política (categoria item errado/troca) e
   aplica o mesmo fluxo de reembolso + cupom de 10%.
3. Em uma conversa simulada de queixa de preferência (comida fria, porção
   pequena) que a política marca como não reembolsável, a Nori **não** oferece
   reembolso nem o cupom de 10% — mantém o comportamento de cortesia atual.
4. Ao final de uma triagem concluída (com ou sem parecer formal exportado), a
   Nori pergunta se pode encerrar a conversa, e o fluxo de encerramento
   existente (botão, timeout de 3 min, tela "Encerrando...") continua
   funcionando sem alteração.
5. O menu "..." do chat não exibe mais "Resumir caso"; "Checklist de
   evidências", "Encaminhar p/ atendente" e "Baixar app" continuam funcionando.
6. `npm run typecheck`, `npm test` e `npm --prefix frontend run build` passam
   sem erros.
7. `tests/evals-retrieval.test.ts` continua com hit@4 = 100% (18/18 + novo
   caso de mercadoria enganosa), após re-ingerir a base de conhecimento.

## Out of Scope (Deferred)

- Implementação real de emissão de reembolso/cupom no sistema (a Nori continua
  sendo um agente de conciliação que *informa/oferece*, não executa transações
  financeiras) — isso exigiria integração com gateway de pagamento, fora do
  escopo deste app fictício de entrevista.
- Qualquer mudança no fluxo de "Encaminhar p/ atendente" (handoff) ou no
  endpoint `/api/handoff`.
- Mudar os prazos originais da tabela "Prazos de reembolso por forma de
  pagamento" para além do ajuste de "reduzir/citar como 2 dias úteis" na
  oferta — a tabela base por método de pagamento permanece como referência.

## Open Questions

- Nenhuma pendente — as dúvidas sobre prazo do cupom (10%), prazo do
  reembolso (2 dias úteis vs. manter prazos por pagamento) e escopo da
  remoção de "Resumir caso" foram esclarecidas com o usuário antes desta
  spec.
