// Modulo coherence do Projeto Kora
// Conducao conversacional, diretrizes adaptativas e validacao de coerencia do Nori

export { montarPromptSistema, montarContextoRAG, DIRETRIZES_PADRAO } from './prompt.js';
export type { DiretrizesEstilo } from './prompt.js';
export { carregarDiretrizes } from './adaptive.js';
export { ehMensagemCasual, ehSaudacao, ehPerguntaMeta, ehPedidoDivulgacao } from './intencao.js';
export { detectarInjecaoPrompt } from './injecao.js';
export { validarHeuristico, validarComLLM, ehRespostaDeRecusa } from './validacao.js';
export type { ResultadoValidacao } from './validacao.js';
