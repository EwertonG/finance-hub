import type { PaymentMethod } from '../../constants/paymentMethods';

export interface Installment {
  id: string;
  description: string;
  type: 'INCOME' | 'EXPENSE';
  installmentTotal: number;
  categoryId: string | null;
  paymentMethod: PaymentMethod | null;
  category: { name: string } | null;
  installmentSummary: {
    count: number;
    paidCount: number;
    remainingCount: number;
    totalAmount: number;
    remainingAmount: number;
    nextDate: string | null;
  };
}
