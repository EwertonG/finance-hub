import { describe, it, expect, beforeEach, vi } from 'vitest';
import { api, resetDatabase, createUser } from '../helpers/api.js';

vi.mock('../../src/lib/csv.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/lib/csv.js')>()),
  MAX_EXPORT_ROWS: 2,
}));

beforeEach(resetDatabase);

async function addTransactions(auth: Record<string, string>, count: number) {
  for (let day = 1; day <= count; day++) {
    await api.post('/transactions').set(auth).send({
      description: `Dia ${day}`, amount: 10, type: 'EXPENSE', date: `2026-10-${String(day).padStart(2, '0')}`,
    });
  }
}

describe('limite da exportação', () => {
  it('exporta normalmente quando cabe no limite', async () => {
    const user = await createUser();
    await addTransactions(user.auth, 2);

    const response = await api.get('/transactions/export?year=2026').set(user.auth);
    expect(response.status).toBe(200);
    expect(response.text.trim().split('\r\n')).toHaveLength(3);
  });

  it('recusa em vez de entregar um arquivo cortado', async () => {
    const user = await createUser();
    await addTransactions(user.auth, 3);

    const response = await api.get('/transactions/export?year=2026').set(user.auth);
    expect(response.status).toBe(400);
    expect(response.body.error).toBe(
      'A exportação passa de 2 lançamentos. Aplique um filtro ou escolha um período menor.'
    );
  });
});
