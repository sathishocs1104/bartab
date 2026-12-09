import { describe, expect, it } from 'vitest';
import { computeBusinessInsights } from '../src/services/businessInsightsService.js';

describe('computeBusinessInsights', () => {
  const now = new Date('2026-12-09T12:00:00+05:30');
  const tables = [
    { id: 't1', name: 'T1', seats: 4 },
    { id: 't2', name: 'T2', seats: 6 },
  ];
  const menuItems = [
    { id: 'm1', name: 'Kingfisher Ultra', category: 'Domestic Beer', size: '330ml', type: 'BAR', price: 30000, active: true },
    { id: 'm2', name: 'Chicken 65', category: 'Non-Veg Appetizers', size: 'Serving', type: 'FOOD', price: 44900, active: true },
    { id: 'm3', name: 'Slow Gin', category: 'Gin', size: '30ml', type: 'BAR', price: 50000, active: true },
    { id: 'm4', name: 'Old Monk', category: 'Rum', size: '30ml', type: 'BAR', price: 20000, active: false },
  ];
  const offers = [
    { id: 'o1', name: 'Happy Hour 20%', kind: 'PERCENT', active: true },
  ];

  const sessions = [
    {
      id: 's1',
      tableId: 't1',
      status: 'CLOSED',
      paymentMethod: 'UPI',
      paidTotal: 149800,
      unpaidTotal: 0,
      ownerDeviceId: 'd1',
      createdAt: '2026-12-04T20:00:00+05:30',
      closedAt: '2026-12-04T21:30:00+05:30',
      billingGeneratedAt: '2026-12-04T21:20:00+05:30',
      booking: { customerName: 'Ravi', customerPhone: '9876543210', partySize: 4 },
      members: [],
      items: [
        { menuItemId: 'm1', nameSnapshot: 'Kingfisher Ultra', priceSnapshot: 30000, discountSnapshot: 12000, offerSnapshot: { id: 'o1', name: 'Happy Hour 20%', kind: 'PERCENT' }, qty: 2, typeSnapshot: 'BAR', status: 'CONFIRMED', createdAt: '2026-12-04T20:10:00+05:30' },
        { menuItemId: 'm2', nameSnapshot: 'Chicken 65', priceSnapshot: 44900, discountSnapshot: 0, offerSnapshot: null, qty: 2, typeSnapshot: 'FOOD', status: 'CONFIRMED', createdAt: '2026-12-04T20:15:00+05:30' },
        { menuItemId: 'm4', nameSnapshot: 'Old Monk', priceSnapshot: 20000, discountSnapshot: 0, offerSnapshot: null, qty: 3, typeSnapshot: 'BAR', status: 'CONFIRMED', createdAt: '2026-12-04T20:20:00+05:30' },
        { menuItemId: 'm2', nameSnapshot: 'Chicken 65', priceSnapshot: 44900, discountSnapshot: 0, offerSnapshot: null, qty: 1, typeSnapshot: 'FOOD', status: 'VOIDED', createdAt: '2026-12-04T20:25:00+05:30' },
      ],
    },
    {
      id: 's2',
      tableId: 't2',
      status: 'CLOSED',
      paymentMethod: 'ESCAPED',
      paidTotal: 0,
      unpaidTotal: 60000,
      ownerDeviceId: 'd2',
      createdAt: '2026-12-05T22:00:00+05:30',
      closedAt: '2026-12-05T23:00:00+05:30',
      booking: { customerName: 'Unknown', customerPhone: null, partySize: 2 },
      members: [],
      items: [
        { menuItemId: 'm1', nameSnapshot: 'Kingfisher Ultra', priceSnapshot: 30000, discountSnapshot: 0, offerSnapshot: null, qty: 2, typeSnapshot: 'BAR', status: 'DISPUTED', createdAt: '2026-12-05T22:10:00+05:30' },
      ],
    },
    // Lapsed regular: 2 visits > 30 days ago
    {
      id: 's3',
      tableId: 't1',
      status: 'CLOSED',
      paymentMethod: 'CASH',
      paidTotal: 200000,
      ownerDeviceId: 'd3',
      createdAt: '2026-10-10T20:00:00+05:30',
      closedAt: '2026-10-10T21:00:00+05:30',
      booking: { customerName: 'Anand', customerPhone: '9000011111', partySize: 3 },
      members: [],
      items: [],
    },
    {
      id: 's4',
      tableId: 't1',
      status: 'CLOSED',
      paymentMethod: 'CASH',
      paidTotal: 200000,
      ownerDeviceId: 'd3',
      createdAt: '2026-10-20T20:00:00+05:30',
      closedAt: '2026-10-20T21:00:00+05:30',
      booking: { customerName: 'Anand', customerPhone: '9000011111', partySize: 3 },
      members: [],
      items: [],
    },
  ];

  it('computes hourly demand, combos, slow movers, offer ROI, table turnover, leakage, and retention', () => {
    const res = computeBusinessInsights({
      sessions,
      menuItems,
      menuCategories: [],
      offers,
      tables,
      lookbackDays: 90,
      now,
    });

    expect(res.hourlyDemand.peakHours[0].hour).toBe(20);
    expect(res.combos[0].drinkName).toBe('Kingfisher Ultra');
    expect(res.combos[0].foodName).toBe('Chicken 65');
    expect(res.menuHealth.slowMovers.some((m) => m.name === 'Slow Gin')).toBe(true);
    expect(res.menuHealth.unavailableTopSellers[0].name).toBe('Old Monk');
    expect(res.offerRoi.totalDiscountGiven).toBe(12000);
    expect(res.offerRoi.offers[0].netRevenue).toBe(48000);
    expect(res.tableTurnover[0].name).toBe('T1');
    expect(res.tableTurnover[0].avgDurationMinutes).toBe(70);
    expect(res.leakage.voidedQty).toBe(1);
    expect(res.leakage.disputedQty).toBe(2);
    expect(res.leakage.escapedCount).toBe(1);
    expect(res.leakage.avgBillingWaitMinutes).toBe(10);
    expect(res.retention.atRiskRegulars[0].name).toBe('Anand');
    expect(res.retention.vipGroupHosts.some((v) => v.name === 'Ravi')).toBe(true);
  });
});
