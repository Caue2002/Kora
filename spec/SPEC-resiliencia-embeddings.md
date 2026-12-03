# Spec: Resiliencia de Embeddings (chave reserva Gemini)

Status: implementado — embedTexts com fila de chaves
(GEMINI_EMBEDDING_API_KEY -> GEMINI_API_KEY) em rag/embeddings.ts,
testes tests/embeddings.test.ts, env documentada no .env.example;
usuario cadastrou GEMINI_EMBEDDING_API_KEY na Vercel (production) em
03/12/2026

Origem: auditoria de 02-03/12/2026. A cota diaria free-tier de
embeddings do Gemini (1000 requests/dia por projeto GCP) esgotou e
`embedTexts` passou a devolver `null`, degradando a `buscaHibrida`
para lexical — a Nori respondeu sem contexto correto de politicas,
os evals-retrieval falharam (hit@4 semantico impossivel) e o CI
"Evals do Nori" ficou vermelho. O problema se repetiu 3x em uma
semana (runs degradados em eval_runs, ids 395/400/405 — ja limpos).
Contexto: a cota e POR PROJETO GCP, entao uma segunda API key criada
em OUTRO projeto do AI Studio tem cota propria de 1000/dia.

## Objetivo

Tornar a geracao de embeddings tolerante a esgotamento de cota:
quando a chave principal falhar (429 ou indisponibilidade), tentar
automaticamente uma chave reserva, mantendo o MESMO modelo
(`gemini-embedding-001`, 1536 dims) para que os vetores continuem
comparaveis com os chunks ja indexados em `conhecimento_chunks`.

## Decisoes

- `rag/embeddings.ts`: `embedTexts` passa a montar uma FILA de chaves
  — `GEMINI_EMBEDDING_API_KEY` primeiro (chave dedicada de embeddings,
  se existir), depois `GEMINI_API_KEY` como reserva/atual. Hoje a
  ordem e invertida (`GEMINI_API_KEY ?? GEMINI_EMBEDDING_API_KEY`),
  entao a env dedicada nunca era usada quando a principal existia —
  a ordem e corrigida aqui.
- Em falha da primeira chave (HTTP !ok ou excecao/timeout), a
  chamada e repetida UMA vez com a proxima chave da fila. Sem chave
  reserva configurada, comportamento identico ao atual (null).
- Chaves sao tentadas em TODA chamada (sem estado de "esgotada" em
  memoria): a cota e por dia e um 429 pode ser transitorio
  (rate-limit por minuto tambem devolve 429). O custo e no maximo
  1 request extra por chamada durante a indisponibilidade — aceitavel
  e mais simples que circuit breaker.
- Modelo e endpoint NAO mudam: continua `gemini-embedding-001` com
  `outputDimensionality: 1536`. Vetores de providers/modelos
  diferentes NAO sao comparaveis com os chunks indexados — fallback
  para provider terceiro esta FORA de escopo por esse motivo.
- `scripts/ingerir_conhecimento.mjs` e demais consumidores de
  `embedTexts` herdam o fallback automaticamente (mesma funcao).
- Env nova documentada em `.env.example` e README de api/rag se
  houver secao de envs; instrucao de criacao da key no AI Studio
  documentada em docs/ (projeto GCP DIFERENTE da chave principal).

## Fora de escopo (adiado)

- Provider de embedding de terceiros (Jina etc.): vetores de outro
  modelo nao sao comparaveis com os 1536 dims do indice — exigiria
  re-embedding da base inteira. Descartado.
- Cache de embeddings por hash de texto: mensagens de usuario sao
  majoritariamente unicas — hit rate baixo, complexidade sem ganho.
- Circuit breaker persistente de embedding: a fila de 2 chaves ja
  cobre; estado entre instancias serverless nao compensa.
- Guard de eval para rubricas/juiz: risco de ponto cego no CI —
  evals de chat medem qualidade real do modelo, nao so infra.

## Success Criteria

- Com `GEMINI_EMBEDDING_API_KEY` configurada e a principal falhando
  (simulado ou real), `embedTexts` retorna vetores 1536 dims
  funcionais — verificado por teste.
- Sem a env nova, comportamento identico ao atual.
- `npm run typecheck`, `npm test` (suite nao-avaliativa) e
  `npm --prefix frontend run build` verdes.
- `.env.example` documenta `GEMINI_EMBEDDING_API_KEY`.
- Passo a passo de criacao da key documentado para o usuario.

## Boundaries

- Sempre: validar antes de commitar; comentario em portugues;
  commit + push ao final.
- Pedir antes: nenhuma escrita no Supabase/Vercel — o usuario
  cadastra a env na Vercel manualmente (instrucoes entregues).
- Nunca: trocar o modelo/dimensao do embedding; logar valores de
  chave; commitar segredos.

## Open Questions

- Nomes das envs na Vercel: `GEMINI_EMBEDDING_API_KEY` (nova) —
  confirmar que nao colide com env existente no projeto Vercel.
