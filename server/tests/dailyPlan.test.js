import { describe, expect, it } from 'vitest';
import { computeDailyPlan } from '../src/services/dailyPlanService.js';
const now = new Date('2026-12-09T10:00:00+05:30');
const dates = ['2026-11-18', '2026-11-25', '2026-12-02'];
const sessions = dates.flatMap(date => [0, 1].map(n => ({
  id: `${date}-${n}`, tableId: `t${n}`, createdAt: `${date}T18:00:00+05:30`, closedAt: `${date}T20:00:00+05:30`,
  booking: { partySize: 3, createdAt: `${date}T18:00:00+05:30`, extraTables: n ? [{ tableId: 't2' }] : [] },
})));
const menuItems = [{ id: 'beer', name: 'Beer', size: '330 ml', type: 'BAR', active: true }, { id: 'food', name: 'Chicken 65', size: 'Plate', type: 'FOOD', active: false }];
const items = sessions.flatMap(s => menuItems.map(m => ({ sessionId: s.id, menuItemId: m.id, nameSnapshot: m.name, status: 'CONFIRMED', qty: 2, typeSnapshot: m.type })));
const run = (patch = {}) => computeDailyPlan({ sessions, items, menuItems, now, classifyFood: () => 'Chicken', tables: [{ id: 't0', active: true }], staff: [{ role: 'WAITER', active: true }], ...patch });

describe('daily preparation plan', () => {
  it('predicts guests, menu-sized quantities, food groups and simultaneous tables from matching days', () => {
    const plan = run();
    expect(plan.sampleDays).toBe(3);
    expect(plan.customers).toEqual({ expected: 6, low: 6, high: 6 });
    expect(plan.peak).toEqual({ hour: 18, nextDay: false, tables: 3, waiters: 1 });
    expect(plan.drinks[0]).toMatchObject({ name: 'Beer', size: '330 ml', qty: 4 });
    expect(plan.food[0]).toMatchObject({ name: 'Chicken 65', qty: 4, active: false });
    expect(plan.foodGroups).toEqual([{ name: 'Chicken', qty: 4 }]);
    expect(plan.availableTables).toBe(1);
  });
  it('does not turn missing headcounts into invented customer numbers', () => {
    expect(run({ sessions: sessions.map(s => ({ ...s, booking: { ...s.booking, partySize: null } })) }).customers).toBeNull();
  });
  it('counts a shared table once and does not add sequential visits together', () => {
    const shared = sessions.map(s => ({ ...s, tableId: 't0', booking: { ...s.booking, extraTables: [] } }));
    expect(run({ sessions: shared }).peak.tables).toBe(1);
    const sequential = sessions.map((s, i) => i % 2 ? { ...s, createdAt: s.createdAt.replace('18:00', '20:00'), closedAt: s.closedAt.replace('20:00', '21:00'), booking: { ...s.booking, createdAt: s.booking.createdAt.replace('18:00', '20:00'), extraTables: [] } } : s);
    expect(run({ sessions: sequential }).peak.tables).toBe(1);
  });
  it('includes zero-order matching days and ignores cancelled items', () => {
    const sparse = items.filter(i => i.sessionId.startsWith(dates[0]));
    expect(run({ items: [...sparse, { ...items[0], status: 'VOIDED', qty: 500 }] }).drinks[0].qty).toBe(1);
  });
  it('does not use today, different weekdays, or fewer than three observed days', () => {
    const today = { ...sessions[0], id: 'today', createdAt: '2026-12-09T08:00:00+05:30', closedAt: '2026-12-09T09:00:00+05:30', booking: null };
    expect(run({ sessions: [...sessions.slice(2), today] }).ready).toBe(false);
    expect(run({ now: new Date('2026-12-10T10:00:00+05:30') }).ready).toBe(false);
    expect(run({ sessions: [], items: [] }).peak).toBeNull();
  });
  it('keeps after-midnight service attached to its arrival day', () => {
    const overnight = sessions.map(s => {
      const day = s.createdAt.slice(0, 10);
      const next = new Date(+new Date(`${day}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
      return { ...s, createdAt: `${day}T23:30:00+05:30`, closedAt: `${next}T02:00:00+05:30`, booking: { ...s.booking, createdAt: `${day}T23:30:00+05:30` } };
    });
    expect(run({ sessions: overnight }).peak).toMatchObject({ hour: 23, tables: 3 });
  });
});
