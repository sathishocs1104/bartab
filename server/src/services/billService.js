import { config } from '../config.js';

// All money is integer paise. The bill counts CONFIRMED items only (rule 10).
export function totals(items) {
  let confirmedTotal = 0;
  let confirmedCount = 0;
  let pendingTotal = 0;
  let pendingCount = 0;
  for (const i of items) {
    if (i.status === 'CONFIRMED') {
      confirmedTotal += i.priceSnapshot * i.qty;
      confirmedCount += i.qty;
    } else if (i.status === 'PENDING') {
      pendingTotal += i.priceSnapshot * i.qty;
      pendingCount += 1;
    }
  }
  return { confirmedTotal, confirmedCount, pendingTotal, pendingCount };
}

export function computeBill(items, approvedMemberCount) {
  const t = totals(items);
  const n = Math.max(1, approvedMemberCount);
  const perMember = Math.ceil(t.confirmedTotal / n); // rounded up so the bar is never short
  const blockers = items.filter((i) => i.status === 'DISPUTED' || i.status === 'VOID_REQUESTED').length;
  const rupees = (t.confirmedTotal / 100).toFixed(2);
  const upiUri =
    `upi://pay?pa=${encodeURIComponent(config.upiId)}&pn=${encodeURIComponent(config.upiName)}` +
    `&am=${rupees}&cu=INR`;
  return { lines: consolidate(items), total: t.confirmedTotal, itemCount: t.confirmedCount, memberCount: n, perMember, blockers, upiUri, ...t };
}

// Receipt lines: the same item at the same price is merged across batches ("Beer x4").
export function consolidate(items) {
  const map = new Map();
  for (const i of items) {
    if (i.status !== 'CONFIRMED') continue;
    const key = `${i.nameSnapshot}|${i.priceSnapshot}`;
    const line = map.get(key) || { name: i.nameSnapshot, price: i.priceSnapshot, qty: 0, amount: 0 };
    line.qty += i.qty;
    line.amount += i.priceSnapshot * i.qty;
    map.set(key, line);
  }
  return [...map.values()].sort((a, b) => b.amount - a.amount);
}
