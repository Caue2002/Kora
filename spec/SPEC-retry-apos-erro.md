# Spec Delta: Retentativa automatica (3x) com aviso "Tentando novamente"

Status: implementado — 02/12/2026. MAX_TENTATIVAS=3 (tentativa original
+ 2 reenvios), etapaStream 'retry' mostra "Tentando novamente...",
erroRetentavel() em alertas.ts, botao "Tentar novamente" removido do
chat-erro. Validado: typecheck e build ok; npm test com 3 falhas de
evals LLM pre-existentes (cota Gemini 429 + rubricas), sem relacao com
a mudanca de frontend.

Spec relacionada: comportamento de erro do chat em `frontend/src/App.tsx`
(`processarEnvio`), alertas em `frontend/src/alertas.ts` e fallback de
saturacao em `api/chat.ts` (`x-fallback`, SPEC-fallback-camadas).

## Objetivo

Quando um envio falha por erro transitorio (saturacao dos modelos,
indisponibilidade, timeout, falha de rede), o sistema deve tentar de
novo **automaticamente ate 3 vezes**, mostrando "Tentando novamente..."
na bolha da assistente durante as tentativas. So se o erro persistir nas
3 tentativas e que o usuario ve a mensagem final de erro — sem botao de
retry manual — informando qual erro continua ocorrendo e sugerindo
tentar em instantes.

Hoje: erros HTTP/rede fazem 1 retentativa silenciosa e depois exibem o
card `chat-erro` com botao "Tentar novamente"; o fallback de saturacao
(HTTP 200 + `x-fallback`) nem retenta — mostra so o banner amarelo por
3s e some.

## Comportamento Atual

- `chamarApi()` falha (excecao de rede/stream): 1 retentativa automatica
  apos 1.2s; se falhar de novo, cai no `catch` externo.
- `r.erro` (HTTP != 200): par user+assistant removido, `erro` recebe
  `{ mensagem, retryTexto }` e o card `chat-erro` exibe botao
  "Tentar novamente" (persistente). Banner `alertaApi` some em 3s.
- `r.fallback` (200 + `x-fallback: 1`): par user+assistant PERMANECE com
  o texto generico do fallback; so o banner `ALERTA_SATURACAO` (503)
  aparece por 3s. Sem retry.
- Toda falha limpa `anexo`: retry manual atual reenvia so o texto (a
  foto se perde).

## Novo Comportamento

1. **Loop de ate 3 tentativas.** `processarEnvio` tenta o envio ate
   `MAX_TENTATIVAS = 3` (tentativa original + 2 reenvios automaticos),
   com espera progressiva (~1.2s entre tentativas). Cada nova tentativa
   chama `chamarApi()` do zero — token Turnstile novo por chamada, como
   hoje.

2. **"Tentando novamente" visivel.** Entre tentativas, a bolha vazia da
   assistente mostra `IndicadorCarregando` + texto "Tentando novamente..."
   via nova etapa `etapaStream = 'retry'` (estilo das etapas
   `gerando`/`tool:`). O stream parcial da tentativa falha e limpo antes
   de cada reenvio, como ja ocorre hoje.

3. **O que conta como falha retentavel.**
   - Excecao de rede/stream (sem resposta HTTP) -> retenta.
   - `r.fallback` (saturacao, HTTP 200) -> retenta; o par
     user+assistant so e removido se esgotar as tentativas (a resposta
     de fallback nunca e aceita como sucesso).
   - `r.erro` com status transitorio (`0`, `429`, `5xx`) -> retenta.
   - `r.erro` com status deterministico (`400`, `401`, `403`, `404`,
     `405`, `413`) -> NAO retenta: a mesma requisicao falharia igual;
     mostra o erro na hora. Helper `erroRetentavel(status)` em
     `alertas.ts` concentra a lista.

4. **Erro final persistente, sem botao.** Esgotadas as 3 tentativas (ou
   erro deterministico imediato), o par user+assistant e removido e o
   card `chat-erro` exibe so a mensagem — o botao "Tentar novamente" e o
   campo `retryTexto` sao removidos. A mensagem informa o erro que
   persiste no formato do alerta: `Erro {codigo} — {texto}. Tente
   novamente em instantes.` (rede = codigo 0 "Sem conexao"; saturacao =
   503 "Saturacao do modelo"). Erros deterministicos mostram so
   `Erro {codigo} — {texto}` (sem sugerir retry que nao ajudaria).
   O banner `alertaApi` continua aparecendo por 3s como hoje.

5. **Foto preservada nas retentativas.** Como as retentativas acontecem
   dentro da mesma execucao de `processarEnvio`, `anexo`/`imagemEnvio`
   continuam disponiveis em todas as tentativas — nada muda; o estado
   `erro` nao precisa mais guardar anexo (nao ha mais retry manual).

## Fora de Escopo

- Retry manual pelo usuario (removido a pedido — o sistema retenta
  sozinho).
- Retry em endpoints auxiliares (Whisper/TTS/handoff) — ja tem
  fallbacks proprios.
- Alteracoes no backend: contrato `x-fallback`/status nao muda.
- Aumentar o numero de tentativas ou backoff exponencial sofisticado.

## Success Criteria

- Saturacao passageira: usuario ve "Tentando novamente..." e a resposta
  real chega se algum modelo recuperar ate a 3a tentativa.
- Saturacao persistente: apos 3 tentativas, card `chat-erro` com
  "Erro 503 — Saturacao do modelo. Tente novamente em instantes." e
  banner amarelo; sem botao.
- Erro deterministico (ex.: 400): card de erro imediato, sem retentativas
  nem "tentando novamente".
- Falha de rede: ate 3 tentativas com aviso; esgotado, "Erro 0 — Sem
  conexao. Tente novamente em instantes."
- `npm run typecheck` e `npm --prefix frontend run build` passam.

## Boundaries

- Sempre: comentarios em portugues; reutilizar `IndicadorCarregando`,
  `chat-erro` e `alerta-api`; atualizar docs no mesmo commit.
- Perguntar antes: mudar o contrato da API, o tempo do banner ou o
  numero de tentativas.
- Nunca: commitar segredos; criar spinner/loading fora do padrao.

## Open Questions

- Interpretacao de "tres vezes": spec assume 3 tentativas NO TOTAL
  (inicial + 2 reenvios). Se a intencao era 1 + 3 reenvios, basta
  ajustar `MAX_TENTATIVAS`.
