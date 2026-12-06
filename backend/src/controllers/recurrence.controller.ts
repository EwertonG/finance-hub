import { Request, Response } from 'express';
import { prisma } from '../lib/prisma.js';
import { ensureSubscriptionTransactions, subscriptionPeriod } from '../lib/recurrence.js';
import { buildDateFilter } from '../lib/dateFilter.js';
import { userOwnsCategory, CATEGORY_NOT_OWNED_ERROR } from '../lib/category.js';
import { splitAmount } from '../lib/money.js';
import { checkBudgetCrossing } from '../lib/budget.js';

export async function createRecurrence(req: Request, res: Response) {
  try {
    const userId = req.userId;
    const {
      description,
      type,
      categoryId,
      startDate,
      kind,
      installmentTotal,
      totalAmount,
      amount,
      startInstallmentNumber,
      paymentMethod,
    } = req.body;

    if (!userId) {
      return res.status(401).json({ error: 'Usuário não autenticado.' });
    }

    if (categoryId && !(await userOwnsCategory(userId, categoryId))) {
      return res.status(400).json({ error: CATEGORY_NOT_OWNED_ERROR });
    }

    const start: Date = startDate;

    if (kind === 'INSTALLMENT') {
      const total: number = installmentTotal;
      const totalAmountNumber: number = totalAmount;

      // Permite registrar uma compra parcelada que já está em andamento (ex:
      // parcelou antes de usar o app, já está na parcela 8 de 10): só gera
      // as parcelas a partir da informada, sem recriar as anteriores.
      const startInstallment: number = startInstallmentNumber;

      const installmentAmounts = splitAmount(totalAmountNumber, total);
      const installmentAmount = installmentAmounts[0];

      const startYear = start.getUTCFullYear();
      const startMonth = start.getUTCMonth();
      const startDay = start.getUTCDate();
      const remainingInstallments = total - startInstallment + 1;

      const recurrence = await prisma.$transaction(async (tx) => {
        const created = await tx.recurrence.create({
          data: {
            description,
            amount: installmentAmount,
            type,
            kind: 'INSTALLMENT',
            startDate: start,
            installmentTotal: total,
            userId,
            categoryId: categoryId ? String(categoryId) : null,
            paymentMethod: paymentMethod || null,
          },
        });

        // Parcelas restantes (a partir de startInstallment) são criadas de uma
        // vez, já que o total é conhecido de antemão (diferente da assinatura,
        // que não tem fim). Datas são UTC-meia-noite; usar getters locais
        // deslocaria o dia.
        await tx.transaction.createMany({
          data: Array.from({ length: remainingInstallments }, (_, i) => {
            const month = startMonth + i;
            const daysInMonth = new Date(Date.UTC(startYear, month + 1, 0)).getUTCDate();
            return {
              description,
              amount: installmentAmounts[startInstallment + i - 1],
              date: new Date(Date.UTC(startYear, month, Math.min(startDay, daysInMonth))),
              type,
              userId,
              categoryId: categoryId ? String(categoryId) : null,
              paymentMethod: paymentMethod || null,
              recurrenceId: created.id,
              installmentNumber: startInstallment + i,
            };
          }),
        });

        return created;
      });

      const budgetAlert =
        type === 'EXPENSE'
          ? await checkBudgetCrossing(userId, categoryId, start, installmentAmounts[startInstallment - 1])
          : null;

      return res.status(201).json({ ...recurrence, budgetAlert });
    }

    // SUBSCRIPTION
    const amountNumber: number = amount;

    const recurrence = await prisma.recurrence.create({
      data: {
        description,
        amount: amountNumber,
        type,
        kind: 'SUBSCRIPTION',
        startDate: start,
        userId,
        categoryId: categoryId ? String(categoryId) : null,
        paymentMethod: paymentMethod || null,
      },
      include: { category: true },
    });

    await ensureSubscriptionTransactions(userId, true);

    return res.status(201).json(recurrence);
  } catch (error) {
    console.error('Erro ao criar recorrência:', error);
    return res.status(500).json({ error: 'Erro interno ao criar recorrência.' });
  }
}

export async function listRecurrences(req: Request, res: Response) {
  try {
    const userId = req.userId;
    const { kind } = req.query;

    if (!userId) {
      return res.status(401).json({ error: 'Usuário não autenticado.' });
    }

    if (kind === 'SUBSCRIPTION') {
      await ensureSubscriptionTransactions(userId);
    }

    const recurrences = await prisma.recurrence.findMany({
      where: {
        userId,
        ...(kind === 'INSTALLMENT' || kind === 'SUBSCRIPTION' ? { kind } : {}),
      },
      include: { category: { select: { id: true, name: true, color: true, icon: true } } },
      orderBy: { createdAt: 'desc' },
    });

    const installmentIds = recurrences.filter((r) => r.kind === 'INSTALLMENT').map((r) => r.id);
    if (installmentIds.length === 0) {
      return res.json(recurrences);
    }

    const installments = await prisma.transaction.findMany({
      where: { userId, recurrenceId: { in: installmentIds } },
      select: { recurrenceId: true, date: true, amount: true },
      orderBy: { date: 'asc' },
    });

    const now = new Date();
    const endOfToday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));

    return res.json(
      recurrences.map((recurrence) => {
        if (recurrence.kind !== 'INSTALLMENT') return recurrence;

        const own = installments.filter((t) => t.recurrenceId === recurrence.id);
        const paid = own.filter((t) => t.date < endOfToday);
        const remaining = own.filter((t) => t.date >= endOfToday);
        const sumCents = (rows: typeof own) => rows.reduce((sum, t) => sum + Math.round(Number(t.amount) * 100), 0);

        return {
          ...recurrence,
          installmentSummary: {
            count: own.length,
            paidCount: paid.length,
            remainingCount: remaining.length,
            totalAmount: sumCents(own) / 100,
            remainingAmount: sumCents(remaining) / 100,
            nextDate: remaining[0]?.date ?? null,
          },
        };
      })
    );
  } catch (error) {
    console.error('Erro ao listar recorrências:', error);
    return res.status(500).json({ error: 'Erro interno ao listar recorrências.' });
  }
}

export async function updateRecurrence(req: Request, res: Response) {
  try {
    const userId = req.userId;
    const { id } = req.params;
    const { active, description, amount, categoryId, paymentMethod, applyToCurrentMonth } = req.body;

    if (!userId) {
      return res.status(401).json({ error: 'Usuário não autenticado.' });
    }

    if (!id) {
      return res.status(400).json({ error: 'ID da recorrência inválido.' });
    }

    const existing = await prisma.recurrence.findFirst({ where: { id: String(id), userId } });
    if (!existing) {
      return res.status(404).json({ error: 'Recorrência não encontrada.' });
    }

    if (categoryId && !(await userOwnsCategory(userId, categoryId))) {
      return res.status(400).json({ error: CATEGORY_NOT_OWNED_ERROR });
    }

    if (existing.kind === 'INSTALLMENT') {
      if (active !== undefined || amount !== undefined) {
        return res.status(400).json({
          error: 'Em parcelamentos, só a descrição, a categoria e a forma de pagamento podem ser alteradas.',
        });
      }

      const installmentFields = {
        ...(description !== undefined ? { description } : {}),
        ...(categoryId !== undefined ? { categoryId } : {}),
        ...(paymentMethod !== undefined ? { paymentMethod } : {}),
      };

      const updatedInstallment = await prisma.$transaction(async (tx) => {
        const recurrence = await tx.recurrence.update({
          where: { id: existing.id },
          data: installmentFields,
          include: { category: { select: { id: true, name: true, color: true, icon: true } } },
        });
        await tx.transaction.updateMany({ where: { recurrenceId: existing.id }, data: installmentFields });
        return recurrence;
      });

      return res.json(updatedInstallment);
    }

    const chargeFields = {
      ...(description !== undefined ? { description } : {}),
      ...(amount !== undefined ? { amount } : {}),
      ...(categoryId !== undefined ? { categoryId } : {}),
      ...(paymentMethod !== undefined ? { paymentMethod } : {}),
    };

    const reactivating = active === true && !existing.active;

    const updated = await prisma.$transaction(async (tx) => {
      const recurrence = await tx.recurrence.update({
        where: { id: existing.id },
        data: {
          ...chargeFields,
          ...(active !== undefined ? { active } : {}),
          ...(reactivating
            ? {
                lastGeneratedPeriod: Math.max(
                  existing.lastGeneratedPeriod,
                  subscriptionPeriod(existing.startDate) - 1
                ),
              }
            : {}),
        },
        include: { category: { select: { id: true, name: true, color: true, icon: true } } },
      });

      if (applyToCurrentMonth && Object.keys(chargeFields).length > 0) {
        const now = new Date();
        await tx.transaction.updateMany({
          where: {
            recurrenceId: existing.id,
            ...buildDateFilter(now.getUTCMonth() + 1, now.getUTCFullYear()),
          },
          data: chargeFields,
        });
      }

      return recurrence;
    });

    if (reactivating) {
      await ensureSubscriptionTransactions(userId, true);
    }

    return res.json(updated);
  } catch (error) {
    console.error('Erro ao atualizar recorrência:', error);
    return res.status(500).json({ error: 'Erro interno ao atualizar recorrência.' });
  }
}

export async function deleteRecurrence(req: Request, res: Response) {
  try {
    const userId = req.userId;
    const { id } = req.params;

    if (!userId) {
      return res.status(401).json({ error: 'Usuário não autenticado.' });
    }

    if (!id) {
      return res.status(400).json({ error: 'ID da recorrência inválido.' });
    }

    const existing = await prisma.recurrence.findFirst({ where: { id: String(id), userId } });
    if (!existing) {
      return res.status(404).json({ error: 'Recorrência não encontrada.' });
    }

    if (req.query.deleteTransactions === 'true') {
      await prisma.$transaction([
        prisma.transaction.deleteMany({ where: { recurrenceId: existing.id, userId } }),
        prisma.recurrence.delete({ where: { id: existing.id } }),
      ]);
    } else {
      await prisma.recurrence.delete({ where: { id: existing.id } });
    }

    return res.status(204).send();
  } catch (error) {
    console.error('Erro ao deletar recorrência:', error);
    return res.status(500).json({ error: 'Erro interno ao deletar recorrência.' });
  }
}
