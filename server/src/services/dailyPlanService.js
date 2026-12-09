import { predictRegularVisits } from './regularVisitService.js';

const DAY = 86400000;
const OFFSET = 330 * 60000;
const dateKey = date => new Date(+new Date(date) + OFFSET).toISOString().slice(0, 10);
const weekday = date => new Date(+new Date(date) + OFFSET).getUTCDay();
const average = values => values.reduce((a, b) => a + b, 0) / values.length;

// Only this tenant's completed visits on previous matching weekdays are supplied.
export function computeDailyPlan({ sessions = [], items = [], menuItems = [], tables = [], staff = [], now = new Date(), lookbackDays = 90, classifyFood = () => 'Other' }) {
  const today = dateKey(now);
  const visits = sessions.filter(s => {
    const start = s.booking?.createdAt || s.createdAt;
    return s.closedAt && +new Date(s.closedAt) <= +now && +new Date(start) >= +now - lookbackDays * DAY
      && dateKey(start) < today && weekday(start) === weekday(now);
  });
  const byDate = new Map();
  for (const s of visits) {
    const key = dateKey(s.booking?.createdAt || s.createdAt);
    if (!byDate.has(key)) byDate.set(key, []);
    byDate.get(key).push(s);
  }
  const dates = [...byDate.keys()].sort();
  const base = { date: today, sampleDays: dates.length, ready: dates.length >= 3, customers: null, peak: null, drinks: [], food: [], foodGroups: [], availableTables: tables.filter(t => t.active).length, availableWaiters: staff.filter(s => s.active && s.role === 'WAITER').length, tablesPerWaiter: 4 };
  base.regularCustomers = predictRegularVisits({ visits, items, menuItems, now });
  if (!base.ready) return base;
  // Recent four matching weekdays contribute 40%; all observed matching days 60%.
  const estimate = values => average(values) * 0.6 + average(values.slice(-4)) * 0.4;
  const totals = dates.map(date => {
    const rows = byDate.get(date);
    return rows.every(s => Number.isInteger(s.booking?.partySize) && s.booking.partySize > 0)
      ? rows.reduce((sum, s) => sum + s.booking.partySize, 0) : null;
  });
  if (totals.every(n => n !== null)) base.customers = { expected: Math.round(estimate(totals)), low: Math.min(...totals), high: Math.max(...totals) };

  // Count simultaneously occupied distinct tables, including multi-table parties.
  // End events are applied before starts; sequential visits are not concurrent.
  const hourly = dates.map(date => {
    const midnight = +new Date(`${date}T00:00:00+05:30`);
    const events = [];
    for (const s of byDate.get(date)) {
      const start = +new Date(s.booking?.createdAt || s.createdAt);
      const end = +new Date(s.closedAt);
      if (!(end > start) || end - start > DAY) continue;
      const ids = [...new Set([s.tableId, ...(Array.isArray(s.booking?.extraTables) ? s.booking.extraTables.map(t => t.tableId) : [])].filter(Boolean))];
      events.push({ time: start, ids, delta: 1 }, { time: end, ids, delta: -1 });
    }
    events.sort((a, b) => a.time - b.time || a.delta - b.delta);
    const occupied = new Map();
    const peaks = Array(48).fill(0);
    for (let i = 0; i < events.length; i++) {
      const event = events[i];
      for (const id of event.ids) {
        const count = (occupied.get(id) || 0) + event.delta;
        if (count > 0) occupied.set(id, count); else occupied.delete(id);
      }
      const next = events[i + 1]?.time || event.time;
      if (next <= event.time) continue;
      for (let hour = Math.max(0, Math.floor((event.time - midnight) / 3600000)); hour < Math.min(48, Math.ceil((next - midnight) / 3600000)); hour++) peaks[hour] = Math.max(peaks[hour], occupied.size);
    }
    return peaks;
  });
  const hours = Array.from({ length: 48 }, (_, hour) => ({ hour, tables: estimate(hourly.map(day => day[hour])) }));
  const busiest = hours.reduce((best, hour) => hour.tables > best.tables ? hour : best, hours[0]);
  if (busiest.tables > 0) {
    const count = Math.ceil(busiest.tables);
    base.peak = { hour: busiest.hour % 24, nextDay: busiest.hour >= 24, tables: count, waiters: Math.ceil(count / base.tablesPerWaiter) };
  }

  const visitDate = new Map(visits.map(s => [s.id, dateKey(s.booking?.createdAt || s.createdAt)]));
  const menu = new Map(menuItems.map(m => [m.id, m]));
  const products = new Map();
  for (const item of items) {
    const date = visitDate.get(item.sessionId);
    if (!date || item.status !== 'CONFIRMED') continue;
    const m = menu.get(item.menuItemId);
    const type = item.typeSnapshot || m?.type;
    if (!['BAR', 'BEVERAGES', 'FOOD'].includes(type)) continue;
    if (!products.has(item.menuItemId)) products.set(item.menuItemId, { menuItemId: item.menuItemId, name: m?.name || item.nameSnapshot, size: m?.size || '', active: m?.active !== false, type, group: type === 'FOOD' ? classifyFood(m?.name || item.nameSnapshot, m?.category || '') : null, counts: new Map() });
    const product = products.get(item.menuItemId);
    product.counts.set(date, (product.counts.get(date) || 0) + item.qty);
  }
  const groups = new Map();
  for (const product of products.values()) {
    const values = dates.map(date => product.counts.get(date) || 0);
    if (product.type === 'FOOD') {
      const counts = groups.get(product.group) || Array(dates.length).fill(0);
      groups.set(product.group, counts.map((count, i) => count + values[i]));
    }
    const { counts, ...details } = product;
    const qty = Math.round(estimate(values));
    if (qty > 0) (product.type === 'FOOD' ? base.food : base.drinks).push({ ...details, qty });
  }
  for (const key of ['drinks', 'food']) base[key] = base[key].sort((a, b) => b.qty - a.qty).slice(0, 5);
  base.foodGroups = [...groups].map(([name, values]) => ({ name, qty: Math.round(estimate(values)) })).filter(g => g.qty > 0).sort((a, b) => b.qty - a.qty);
  return base;
}
