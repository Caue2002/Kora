// Validacoes do POST /api/feedback que nao dependem de Supabase:
// rejeicoes acontecem antes do insert, entao nao gravam nada no banco

import { describe, expect, it } from 'vitest';
import handler from '../api/feedback';

function post(corpo: unknown): Promise<Response> {
  return handler(
    new Request('http://localhost/api/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(corpo),
    }),
  );
}

describe('POST /api/feedback — validacoes', () => {
  it('rejeita metodo GET', async () => {
    const res = await handler(new Request('http://localhost/api/feedback'));
    expect(res.status).toBe(405);
  });

  it('rejeita JSON invalido', async () => {
    const res = await handler(
      new Request('http://localhost/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: 'nao-json',
      }),
    );
    expect(res.status).toBe(400);
  });

  it('rejeita avaliacao fora do enum', async () => {
    const res = await post({ avaliacao: 'positivo' });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ erro: 'Avaliacao invalida' });
  });

  it('rejeita turnoId malformado (antes ia ao banco e voltava 502)', async () => {
    const res = await post({ avaliacao: 'util', turnoId: 'smoke-001' });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ erro: 'turnoId invalido' });
  });

  it('aceita turnoId uuid valido e ausente (chega ao insert)', async () => {
    // Sem Supabase no ambiente de teste unitario o insert falha com 502;
    // o que importa aqui e passar da validacao (nao retornar 400)
    const res = await post({ avaliacao: 'util', turnoId: '123e4567-e89b-42d3-a456-426614174000' });
    expect(res.status).not.toBe(400);
  });
});
