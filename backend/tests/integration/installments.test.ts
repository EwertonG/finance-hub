import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { api, resetDatabase, createUser, findCategoryId, type TestUser } from '../helpers/api.js';

beforeEach(resetDatabase);
afterEach(() => {
  vi.useRealTimers();
});

function setToday(isoDate: string) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${isoDate}T12:00:00.000Z`));
}

async function createInstallment(user: TestUser, extra: Record<string, unknown> = {}) {
  const response = await api.post('/recurrences').set(user.auth).send({
    description: 'Notebook', totalAmount: 600, type: 'EXPENSE', startDate: '2025-10-10',
    kind: 'INSTALLMENT', installmentTotal: 6, paymentMethod: 'CREDIT_CARD', ...extra,
  });
  expect(response.status).toBe(201);
  return response.body.id as string;
}

async function installmentTransactions(user: TestUser, id: string) {
  const response = await api.get('/transactions').set(user.auth);
  return response.body.data.filter((t: { recurrenceId: string | null }) => t.recurrenceId === id);
}

describe('lista de parcelamentos', () => {
  it('mostra total, parcelas pagas, restantes e a próxima', async () => {
    const user = await createUser();
    setToday('2025-12-06');
    const id = await createInstallment(user);

    const response = await api.get('/recurrences?kind=INSTALLMENT').set(user.auth);
    const purchase = response.body.find((r: { id: string }) => r.id === id);

    expect(purchase.installmentSummary).toEqual({
      count: 6,
      paidCount: 2,
      remainingCount: 4,
      totalAmount: 600,
      remainingAmount: 400,
      nextDate: '2025-12-10T00:00:00.000Z',
    });
  });

  it('assinaturas não recebem o resumo de parcelas', async () => {
    const user = await createUser();
    await api.post('/recurrences').set(user.auth).send({
      description: 'Streaming', amount: 40, type: 'EXPENSE', startDate: '2025-10-10', kind: 'SUBSCRIPTION',
    });

    const response = await api.get('/recurrences?kind=SUBSCRIPTION').set(user.auth);
    expect(response.body[0].installmentSummary).toBeUndefined();
  });
});

describe('editar parcelamento', () => {
  it('aplica descrição, categoria e forma de pagamento a todas as parcelas', async () => {
    const user = await createUser();
    const leisure = await findCategoryId(user, 'Lazer');
    const id = await createInstallment(user);

    const response = await api.put(`/recurrences/${id}`).set(user.auth).send({
      description: 'Notebook do trabalho', categoryId: leisure, paymentMethod: 'PIX',
    });
    expect(response.status).toBe(200);

    const transactions = await installmentTransactions(user, id);
    expect(transactions).toHaveLength(6);
    for (const t of transactions) {
      expect(t).toMatchObject({ description: 'Notebook do trabalho', categoryId: leisure, paymentMethod: 'PIX' });
    }
  });

  it('não permite mudar o valor nem pausar', async () => {
    const user = await createUser();
    const id = await createInstallment(user);

    const amount = await api.put(`/recurrences/${id}`).set(user.auth).send({ amount: 50 });
    const pause = await api.put(`/recurrences/${id}`).set(user.auth).send({ active: false });

    expect(amount.status).toBe(400);
    expect(pause.status).toBe(400);
  });
});

describe('excluir parcelamento', () => {
  it('exclui a compra inteira com todas as parcelas', async () => {
    const user = await createUser();
    const id = await createInstallment(user);

    const response = await api.delete(`/recurrences/${id}?deleteTransactions=true`).set(user.auth);
    expect(response.status).toBe(204);
    expect(await installmentTransactions(user, id)).toHaveLength(0);

    const all = await api.get('/transactions').set(user.auth);
    expect(all.body.total).toBe(0);
  });

  it('sem a opção, mantém as parcelas já lançadas', async () => {
    const user = await createUser();
    await createInstallment(user);

    const list = await api.get('/recurrences?kind=INSTALLMENT').set(user.auth);
    await api.delete(`/recurrences/${list.body[0].id}`).set(user.auth);

    const all = await api.get('/transactions').set(user.auth);
    expect(all.body.total).toBe(6);
  });

  it('não apaga parcelas de outro usuário', async () => {
    const ana = await createUser();
    const bia = await createUser();
    const id = await createInstallment(ana);

    const response = await api.delete(`/recurrences/${id}?deleteTransactions=true`).set(bia.auth);
    expect(response.status).toBe(404);
    expect(await installmentTransactions(ana, id)).toHaveLength(6);
  });
});
