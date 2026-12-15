import { describe, it, expect } from 'vitest';
import { todayLocalISO } from './date';

describe('todayLocalISO', () => {
  it('usa o dia local, mesmo quando em UTC já é o dia seguinte', () => {
    const lateEvening = new Date(2026, 11, 6, 21, 30);
    expect(todayLocalISO(lateEvening)).toBe('2026-12-06');
  });

  it('completa mês e dia com zero', () => {
    expect(todayLocalISO(new Date(2026, 0, 5, 9, 0))).toBe('2026-01-05');
  });
});
