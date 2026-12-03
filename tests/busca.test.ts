// Regressao do fallback lexical do RAG (rag/search.ts): a buscaLexical
// monta um filtro or=() do PostgREST — pontuacao nos termos (virgula,
// parentese, dois-pontos) quebrava a query com erro 400 e zerava os
// resultados justo quando o embedding esta indisponivel. Estes testes
// cobrem a extracao de termos e o caminho real da buscaHibrida.

import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buscaHibrida, extrairTermosLexicais } from '../rag/search';

function carregarEnv() {
  try {
    const linhas = readFileSync(join(__dirname, '..', '.env'), 'utf8').split(/\r?\n/);
    for (const l of linhas) {
      const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && !process.env[m[1]!]) process.env[m[1]!] = m[2];
    }
  } catch {
    // sem .env: testes de integracao serao pulados
  }
}
carregarEnv();

const temCredenciais = () =>
  Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);

describe('extrairTermosLexicais', () => {
  it('remove pontuacao que quebraria o filtro or=()', () => {
    const termos = extrairTermosLexicais('pedido, chegou (frio!) reembolso?');
    for (const t of termos) {
      expect(t).toMatch(/^[\p{L}\p{N}]+$/u);
    }
    expect(termos).toContain('pedido');
    expect(termos).toContain('chegou');
    expect(termos).toContain('frio');
    expect(termos).toContain('reembolso');
  });

  it('deduplica e limita a 5 termos', () => {
    const termos = extrairTermosLexicais('pedido pedido pedido item item qualidade atraso pagamento');
    expect(termos).toHaveLength(5);
    expect(new Set(termos).size).toBe(termos.length);
  });

  it('consulta sem termos validos devolve vazio', () => {
    expect(extrairTermosLexicais('oi de a')).toEqual([]);
    expect(extrairTermosLexicais('')).toEqual([]);
  });
});

describe('buscaHibrida com pontuacao na consulta', () => {
  // O bug original: "item faltante," gerava termo "faltante," e o
  // PostgREST respondia 400 — a busca voltava vazia. Com o fix, tanto o
  // modo hibrido quanto o lexical degradado devem achar trechos.
  it('consulta com virgula retorna trechos', async () => {
    if (!temCredenciais()) return;
    const r = await buscaHibrida('item faltante, preciso de reembolso urgente', 4);
    expect(r.trechos.length).toBeGreaterThan(0);
  }, 20000);

  it('consulta vazia devolve vazio sem chamar o banco', async () => {
    const r = await buscaHibrida('   ', 4);
    expect(r.trechos).toEqual([]);
    expect(r.modo).toBe('lexical');
  });
});
