// Regressao da fila de chaves de embedding (rag/embeddings.ts):
// embedTexts tenta GEMINI_EMBEDDING_API_KEY primeiro e cai para
// GEMINI_API_KEY quando a primeira falha — a cota free do Gemini e por
// projeto GCP, entao a chave dedicada de outro projeto dobra a cota
// diaria. Estes testes mockam fetch e as envs, sem rede.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { embedTexts } from '../rag/embeddings';

const EMB_KEYS = ['GEMINI_API_KEY', 'GEMINI_EMBEDDING_API_KEY', 'GEMINI_EMBEDDING_MODEL'] as const;
const envBackup: Record<string, string | undefined> = {};

function setEnv(vals: Partial<Record<(typeof EMB_KEYS)[number], string>>) {
  for (const k of EMB_KEYS) {
    if (!(k in envBackup)) envBackup[k] = process.env[k];
    delete process.env[k];
  }
  for (const [k, v] of Object.entries(vals)) {
    if (v !== undefined) process.env[k] = v;
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  for (const k of EMB_KEYS) {
    if (envBackup[k] === undefined) delete process.env[k];
    else process.env[k] = envBackup[k];
  }
});

function mockFetchSequencia(...respostas: Array<{ ok: boolean; json?: unknown }>) {
  const chamadas: string[] = [];
  let i = 0;
  vi.stubGlobal('fetch', async (url: string | URL | Request) => {
    chamadas.push(String(url));
    const r = respostas[Math.min(i++, respostas.length - 1)]!;
    return {
      ok: r.ok,
      json: async () => r.json ?? {},
    } as Response;
  });
  return chamadas;
}

const jsonOk = { embeddings: [{ values: [0.1, 0.2] }, { values: [0.3, 0.4] }] };

describe('embedTexts — fila de chaves', () => {
  it('sem nenhuma chave retorna null sem chamar fetch', async () => {
    setEnv({});
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    expect(await embedTexts(['a'])).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('usa GEMINI_EMBEDDING_API_KEY primeiro quando configurada', async () => {
    setEnv({ GEMINI_API_KEY: 'principal', GEMINI_EMBEDDING_API_KEY: 'reserva' });
    const chamadas = mockFetchSequencia({ ok: true, json: jsonOk });
    const r = await embedTexts(['a', 'b']);
    expect(r).toHaveLength(2);
    expect(chamadas).toHaveLength(1);
    expect(chamadas[0]).toContain('key=reserva');
  });

  it('cai para GEMINI_API_KEY quando a dedicada falha', async () => {
    setEnv({ GEMINI_API_KEY: 'principal', GEMINI_EMBEDDING_API_KEY: 'reserva' });
    const chamadas = mockFetchSequencia({ ok: false }, { ok: true, json: jsonOk });
    const r = await embedTexts(['a', 'b']);
    expect(r).toHaveLength(2);
    expect(chamadas).toHaveLength(2);
    expect(chamadas[0]).toContain('key=reserva');
    expect(chamadas[1]).toContain('key=principal');
  });

  it('retorna null quando todas as chaves falham', async () => {
    setEnv({ GEMINI_API_KEY: 'principal', GEMINI_EMBEDDING_API_KEY: 'reserva' });
    const chamadas = mockFetchSequencia({ ok: false });
    expect(await embedTexts(['a'])).toBeNull();
    expect(chamadas).toHaveLength(2);
  });

  it('deduplica quando a mesma chave esta nas duas envs', async () => {
    setEnv({ GEMINI_API_KEY: 'igual', GEMINI_EMBEDDING_API_KEY: 'igual' });
    const chamadas = mockFetchSequencia({ ok: true, json: { embeddings: [{ values: [1] }] } });
    await embedTexts(['a']);
    expect(chamadas).toHaveLength(1);
  });

  it('sem chave dedicada usa so GEMINI_API_KEY (comportamento anterior)', async () => {
    setEnv({ GEMINI_API_KEY: 'principal' });
    const chamadas = mockFetchSequencia({ ok: true, json: { embeddings: [{ values: [1] }] } });
    await embedTexts(['a']);
    expect(chamadas).toHaveLength(1);
    expect(chamadas[0]).toContain('key=principal');
  });

  it('excecao de rede tambem dispara fallback para a proxima chave', async () => {
    setEnv({ GEMINI_API_KEY: 'principal', GEMINI_EMBEDDING_API_KEY: 'reserva' });
    const chamadas: string[] = [];
    let i = 0;
    vi.stubGlobal('fetch', async (url: string | URL | Request) => {
      chamadas.push(String(url));
      if (i++ === 0) throw new Error('network');
      return { ok: true, json: async () => jsonOk } as Response;
    });
    const r = await embedTexts(['a', 'b']);
    expect(r).toHaveLength(2);
    expect(chamadas).toHaveLength(2);
  });
});
