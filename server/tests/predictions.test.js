import { describe, expect, it } from 'vitest';
import {
  analyzeSalesHistory,
  classifyDrinkFamily,
  classifyFoodSegment,
  computeMonthlyCustomerAndWaiterStats,
} from '../src/services/predictionService.js';

describe('predictionService classification helpers', () => {
  it('classifies food items into Chicken, Veg, Seafood, Mutton', () => {
    expect(classifyFoodSegment('Chicken 65', 'Non-Veg Appetizers')).toBe('Chicken');
    expect(classifyFoodSegment('Paneer Tikka', 'Veg Appetizers')).toBe('Veg');
    expect(classifyFoodSegment('Karuveppilai Prawn Fry', 'Non-Veg Appetizers')).toBe('Seafood');
    expect(classifyFoodSegment('Lamb Shakshuka', 'Non-Veg Appetizers')).toBe('Mutton / Meat');
  });

  it('classifies bar items into drink families', () => {
    expect(classifyDrinkFamily('Kingfisher Ultra', 'Domestic Beer')).toBe('Beer');
    expect(classifyDrinkFamily('Jameson Irish', 'Whiskey')).toBe('Whiskey');
    expect(classifyDrinkFamily('Absolut Blue', 'Vodka')).toBe('Vodka');
  });
});

describe('analyzeSalesHistory', () => {
  const now = new Date('2026-12-09T12:00:00+05:30'); // Wednesday
  const menuItems = [
    { id: 'm1', name: 'Kingfisher Ultra', category: 'Domestic Beer', size: '330ml', type: 'BAR', origin: 'LOCAL' },
    { id: 'm2', name: 'Jameson', category: 'Whiskey', size: '30ml', type: 'BAR', origin: 'IMPORTED' },
    { id: 'm3', name: 'Chicken 65', category: 'Non-Veg Appetizers', size: 'Serving', type: 'FOOD', origin: 'NOT_APPLICABLE' },
    { id: 'm4', name: 'Paneer Tikka', category: 'Veg Appetizers', size: 'Serving', type: 'FOOD', origin: 'NOT_APPLICABLE' },
  ];

  // 2026-12-04 is Friday, 2026-12-01 is Tuesday
  const items = [
    { id: 'i1', menuItemId: 'm1', nameSnapshot: 'Kingfisher Ultra', priceSnapshot: 30000, discountSnapshot: 0, qty: 12, typeSnapshot: 'BAR', status: 'CONFIRMED', createdAt: '2026-12-04T20:00:00+05:30' },
    { id: 'i2', menuItemId: 'm2', nameSnapshot: 'Jameson', priceSnapshot: 55000, discountSnapshot: 0, qty: 4, typeSnapshot: 'BAR', status: 'CONFIRMED', createdAt: '2026-12-04T21:00:00+05:30' },
    { id: 'i3', menuItemId: 'm3', nameSnapshot: 'Chicken 65', priceSnapshot: 44900, discountSnapshot: 0, qty: 8, typeSnapshot: 'FOOD', status: 'CONFIRMED', createdAt: '2026-12-04T20:30:00+05:30' },
    { id: 'i4', menuItemId: 'm4', nameSnapshot: 'Paneer Tikka', priceSnapshot: 35000, discountSnapshot: 0, qty: 3, typeSnapshot: 'FOOD', status: 'CONFIRMED', createdAt: '2026-12-01T19:00:00+05:30' },
    { id: 'i5', menuItemId: 'm1', nameSnapshot: 'Kingfisher Ultra', priceSnapshot: 30000, discountSnapshot: 0, qty: 99, typeSnapshot: 'BAR', status: 'VOIDED', createdAt: '2026-12-04T20:00:00+05:30' },
  ];

  const sessions = [
    { id: 's1', createdAt: '2026-12-04T19:30:00+05:30', closedAt: '2026-12-04T22:00:00+05:30', paidTotal: 939200 },
    { id: 's2', createdAt: '2026-12-01T18:30:00+05:30', closedAt: '2026-12-01T20:00:00+05:30', paidTotal: 105000 },
  ];

  it('computes Mon-Sun weekday breakdown, bar families, food segments, and festivals', () => {
    const res = analyzeSalesHistory({ items, sessions, menuItems, menuCategories: [], lookbackDays: 30, now });
    expect(res.meta.totalConfirmedItems).toBe(4);
    expect(res.weekdays).toHaveLength(7);

    const friday = res.weekdays[4]; // 0=Mon .. 4=Fri
    expect(friday.short).toBe('Fri');
    expect(friday.drinkFamilies[0].family).toBe('Beer');
    expect(friday.foodSegments[0].segment).toBe('Chicken');

    expect(res.foodInsights.segments[0].segment).toBe('Chicken');
    expect(res.foodInsights.segments[0].totalQty).toBe(8);
    expect(res.foodInsights.segments[1].segment).toBe('Veg');
    expect(res.foodInsights.segments[1].totalQty).toBe(3);

    expect(res.festivals.some((f) => f.id === 'diwali')).toBe(true);
    expect(res.festivals.some((f) => f.id === 'pongal')).toBe(true);
  });
});

describe('computeMonthlyCustomerAndWaiterStats', () => {
  const now = new Date('2026-12-09T12:00:00+05:30');
  const staff = [
    { id: 'w1', name: 'Arun', role: 'WAITER', active: true },
    { id: 'w2', name: 'Karthik', role: 'WAITER', active: true },
  ];
  const sessions = [
    {
      id: 's1', status: 'CLOSED', paymentMethod: 'UPI', paidTotal: 250000, ownerDeviceId: 'd1',
      createdAt: '2026-12-02T19:00:00+05:30', closedAt: '2026-12-02T21:00:00+05:30',
      booking: { customerName: 'Ravi', customerPhone: '9876543210', partySize: 4, createdByStaffId: 'w1' },
      members: [], items: [{ nameSnapshot: 'Kingfisher Ultra', qty: 4, status: 'CONFIRMED', addedByStaffId: 'w1' }],
    },
    {
      id: 's2', status: 'CLOSED', paymentMethod: 'CASH', paidTotal: 150000, ownerDeviceId: 'd1',
      createdAt: '2026-12-05T19:00:00+05:30', closedAt: '2026-12-05T21:00:00+05:30',
      booking: { customerName: 'Ravi', customerPhone: '9876543210', partySize: 3, createdByStaffId: 'w1' },
      members: [], items: [{ nameSnapshot: 'Chicken 65', qty: 2, status: 'CONFIRMED', addedByStaffId: 'w1' }],
    },
    {
      id: 's3', status: 'CLOSED', paymentMethod: 'CARD', paidTotal: 500000, ownerDeviceId: 'd2',
      createdAt: '2026-12-06T20:00:00+05:30', closedAt: '2026-12-06T22:00:00+05:30',
      booking: { customerName: 'Suresh', customerPhone: '9123456789', partySize: 2, createdByStaffId: 'w2' },
      members: [], items: [{ nameSnapshot: 'Jameson', qty: 5, status: 'CONFIRMED', addedByStaffId: 'w2' }],
    },
  ];

  it('tracks monthly repeat customers, max visits, and waiter attendance', () => {
    const stats = computeMonthlyCustomerAndWaiterStats({ sessions, staff, month: '2026-12', now });
    expect(stats.repeatCustomerCount).toBe(1);
    expect(stats.repeatRevenueTotal).toBe(400000);
    expect(stats.repeatedCustomers[0].name).toBe('Ravi');
    expect(stats.repeatedCustomers[0].visits).toBe(2);
    expect(stats.maxVisitsCount).toBe(2);
    expect(stats.waiterAttendance[0].name).toBe('Arun');
    expect(stats.waiterAttendance[0].customersAttended).toBe(7);
    expect(stats.waiterAttendance[1].name).toBe('Karthik');
    expect(stats.waiterAttendance[1].customersAttended).toBe(2);
  });
});
