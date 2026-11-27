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
  return { total: t.confirmedTotal, itemCount: t.confirmedCount, memberCount: n, perMember, blockers, upiUri, ...t };
}
