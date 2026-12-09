import { describe, it, expect } from 'vitest';
import { computeDailyPlan } from '../src/services/dailyPlanService.js';
const now = new Date('2026-12-11T10:00:00+05:30');
const days = ['2026-12-04', '2026-11-27', '2026-11-20', '2026-11-13', '2026-11-06'];
const visit = (date, patch = {}) => ({
  id: date, tableId: 't1', createdAt: `${date}T19:00:00+05:30`, closedAt: `${date}T21:00:00+05:30`,
  booking: { customerName: 'Ravi', customerPhone: '9876543210', partySize: 3, ...patch },
});
const run = (sessions, items = []) => computeDailyPlan({ sessions, items, now }).regularCustomers;

describe('regular customers likely to visit', () => {
  it('matches phone formats and counts separate days, with group and order information', () => {
    const sessions = days.slice(0, 4).map(day => visit(day));
    sessions[0].booking.customerPhone = '+91 98765-43210';
    sessions.push({ ...visit(days[0]), id: 'second-bill' });
    const result = run(sessions, [
      { sessionId: days[0], menuItemId: 'beer', nameSnapshot: 'Kingfisher', typeSnapshot: 'BAR', status: 'CONFIRMED', qty: 3 },
      { sessionId: days[0], menuItemId: 'bad', nameSnapshot: 'Cancelled', typeSnapshot: 'FOOD', status: 'VOIDED', qty: 100 },
    ]);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ name: 'Ravi', visitedDays: 4, comparedDays: 5, arrivalHour: 19, usualGroupSize: 3, phoneLast4: '3210', favouriteOrders: [{ name: 'Kingfisher', size: '' }] });
    expect(result[0]).not.toHaveProperty('phone');
  });
  it('counts missed calendar weeks even when no other customer visited', () => {
    expect(run(days.slice(0, 3).map(day => visit(day)))[0]).toMatchObject({ visitedDays: 3, comparedDays: 5 });
  });
  it('does not merge identical names with different or missing phone numbers', () => {
    const sessions = days.slice(0, 2).map(day => visit(day));
    sessions.push(visit(days[2], { customerPhone: '9876543211' }));
    sessions.push(visit(days[3], { customerPhone: '' }));
    expect(run(sessions)).toEqual([]);
  });
  it('excludes stale patterns, other weekdays and repeated bills on just one day', () => {
    expect(run(days.slice(2).map(day => visit(day)))).toEqual([]);
    expect(run([0, 1, 2].map(i => ({ ...visit(days[0]), id: String(i) })))).toEqual([]);
    expect(run(['2026-12-03', '2026-11-26', '2026-11-19'].map(day => visit(day)))).toEqual([]);
  });
  it('does not invent group size or a regular hour when records vary', () => {
    const sessions = days.slice(0, 3).map((day, i) => ({ ...visit(day, { partySize: null }), createdAt: `${day}T${17 + i}:00:00+05:30` }));
    expect(run(sessions)[0]).toMatchObject({ usualGroupSize: null, arrivalHour: null, favouriteOrders: [] });
  });
});
