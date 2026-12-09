import { describe, it, expect, vi } from 'vitest';

vi.mock('../src/db.js', () => ({
  prisma: {
    orderItem: { findMany: vi.fn() },
    session: { findMany: vi.fn().mockResolvedValue([]) },
    table: { findMany: vi.fn().mockResolvedValue([]) },
    staff: { findMany: vi.fn().mockResolvedValue([]) },
    menuItem: { findMany: vi.fn().mockResolvedValue([]) },
    menuCategory: { findMany: vi.fn().mockResolvedValue([]) },
  },
}));
import { prisma } from '../src/db.js';
import { buildPredictions } from '../src/services/predictionService.js';

describe('prediction query', () => {
  it('keeps paid confirmed sales when passing selected database fields to the calculator', async () => {
    const item = {
      id: 'item-1', menuItemId: 'menu-1', nameSnapshot: 'Cola',
      status: 'CONFIRMED', priceSnapshot: 5000, discountSnapshot: 0,
      qty: 2, typeSnapshot: 'BEVERAGES', createdAt: new Date('2026-12-08T12:00:00Z'),
    };
    // Model Prisma projection: omitted fields must not reach the calculator.
    prisma.orderItem.findMany.mockImplementation(async ({ select }) => [
      Object.fromEntries(Object.keys(select).filter(key => select[key]).map(key => [key, item[key]])),
    ]);
    const report = await buildPredictions({ days: 90 }, new Date('2026-12-09T12:00:00Z'));
    expect(report.meta.totalQty).toBe(2);
    expect(report.meta.totalRevenue).toBe(10000);
    expect(report.meta.hasEnoughData).toBe(true);
  });
});
