const DAY = 86400000;
const OFFSET = 330 * 60000;
const dateKey = value => new Date(+new Date(value) + OFFSET).toISOString().slice(0, 10);

function phoneKey(value) {
  let digits = String(value || '').replace(/[\s()+.-]/g, '');
  if (/^91\d{10}$/.test(digits)) digits = digits.slice(2);
  return /^\d{10,15}$/.test(digits) ? digits : null;
}

export function predictRegularVisits({ visits, items, menuItems, now }) {
  // Calendar weeks, not just weeks with sales: absence must count as absence.
  const previousDays = Array.from({ length: 5 }, (_, i) => dateKey(+now - (i + 1) * 7 * DAY));
  const people = new Map();
  const sessionPeople = new Map();
  for (const visit of visits) {
    const start = visit.booking?.createdAt || visit.createdAt;
    const date = dateKey(start);
    const phone = phoneKey(visit.booking?.customerPhone);
    if (!phone || !previousDays.includes(date)) continue;
    if (!people.has(phone)) people.set(phone, { id: visit.id, phoneLast4: phone.slice(-4), name: '', latest: 0, days: new Map(), orders: new Map() });
    const person = people.get(phone);
    const timestamp = +new Date(start);
    if (timestamp >= person.latest) {
      person.latest = timestamp;
      person.name = visit.booking?.customerName?.trim() || `Guest ending ${phone.slice(-4)}`;
    }
    // Multiple bills on one visit day must not increase the attendance rate.
    const existing = person.days.get(date);
    if (!existing || timestamp < existing.timestamp) person.days.set(date, { timestamp, partySize: visit.booking?.partySize });
    sessionPeople.set(visit.id, person);
  }
  const menu = new Map(menuItems.map(item => [item.id, item]));
  for (const item of items) {
    const person = sessionPeople.get(item.sessionId);
    if (!person || item.status !== 'CONFIRMED' || !(item.qty > 0)) continue;
    const product = menu.get(item.menuItemId);
    const type = item.typeSnapshot || product?.type;
    if (!['BAR', 'BEVERAGES', 'FOOD'].includes(type)) continue;
    const order = person.orders.get(item.menuItemId) || { name: product?.name || item.nameSnapshot, size: product?.size || '', qty: 0 };
    order.qty += item.qty;
    person.orders.set(item.menuItemId, order);
  }
  return [...people.values()]
    .filter(person => person.days.size >= 3 && previousDays.slice(0, 2).some(date => person.days.has(date)))
    .sort((a, b) => b.days.size - a.days.size || b.latest - a.latest)
    .slice(0, 6)
    .map(person => {
      const arrivals = [...person.days.values()];
      const hours = new Map();
      for (const arrival of arrivals) {
        const hour = new Date(arrival.timestamp + OFFSET).getUTCHours();
        hours.set(hour, (hours.get(hour) || 0) + 1);
      }
      const commonHour = [...hours].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
      const groups = arrivals.map(a => a.partySize).filter(n => Number.isInteger(n) && n > 0).sort((a, b) => a - b);
      return {
        id: person.id, name: person.name, phoneLast4: person.phoneLast4,
        visitedDays: person.days.size, comparedDays: 5,
        arrivalHour: commonHour[1] >= 2 ? commonHour[0] : null,
        usualGroupSize: groups.length >= 2 ? groups[Math.floor(groups.length / 2)] : null,
        favouriteOrders: [...person.orders.values()].sort((a, b) => b.qty - a.qty).slice(0, 3).map(({ name, size }) => ({ name, size })),
      };
    });
}
