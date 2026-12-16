import { lineAmount } from './offerService.js';
import { prisma } from '../db.js';
import { config } from '../config.js';
import { getBillingSettings } from './billingSettings.js';
import { listPrinters } from './printerService.js';
import { HttpError } from '../errors.js';
import { layoutOf, tableNames } from './layout.js';

// All money is integer paise. The bill counts CONFIRMED items only (rule 10).
export function totals(items) {
  let confirmedTotal = 0;
  let confirmedCount = 0;
  let pendingTotal = 0;
  let pendingCount = 0;
  for (const i of items) {
    if (i.status === 'CONFIRMED') {
      confirmedTotal += lineAmount(i);
      confirmedCount += i.qty;
    } else if (i.status === 'PENDING') {
      pendingTotal += lineAmount(i);
      pendingCount += 1;
    }
  }
  return { confirmedTotal, confirmedCount, pendingTotal, pendingCount };
}

export function computeBill(items, approvedMemberCount, { partySize = null, sponsorPays = false, discountPercent = 0, billingSettings = null, upiId = null } = {}) {
  const t = totals(items);
  const settings = billingSettings || {};
  const confirmed = items.filter(i => i.status === 'CONFIRMED');
  const subtotal = confirmed.reduce((sum, i) => sum + i.priceSnapshot * i.qty, 0);
  const offerDiscount = confirmed.reduce((sum, i) => sum + (i.discountSnapshot || 0), 0);
  // Apply the final bill discount to the remaining amount after item offers.
  const manualBase = confirmed.reduce((sum, i) => sum + lineAmount(i), 0);
  const discountAmount = Math.round(manualBase * discountPercent / 100);
  const taxBase = types => confirmed.filter(i => types.includes(i.typeSnapshot));
  const discounted = list => {
    const base = list.reduce((sum, i) => sum + lineAmount(i), 0);
    return base - Math.round(base * discountPercent / 100);
  };
  const bar = taxBase(['BAR']);
  const gstBase = taxBase(['FOOD', 'BEVERAGES', 'TOBACCO']);
  const cgst = settings.gstEnabled ? Math.round(discounted(gstBase) * settings.gstRate / 200) : 0;
  const sgst = cgst;
  const vat = settings.vatEnabled ? Math.round(discounted(bar) * settings.vatRate / 100) : 0;
  const beforeRounding = subtotal - offerDiscount - discountAmount + cgst + sgst + vat;
  const total = billingSettings ? Math.round(beforeRounding / 100) * 100 : beforeRounding;
  const charges = { subtotal, offerDiscount, discountPercent, discountAmount, cgst, sgst, vat, gstRate: settings.gstEnabled ? settings.gstRate : 0, vatRate: settings.vatEnabled ? settings.vatRate : 0, roundOff: total - beforeRounding };
  const n = Math.max(1, partySize || approvedMemberCount); // real head count when the waiter entered it
  const perMember = sponsorPays ? null : Math.ceil(total / n); // a sponsor pays everything: no split
  const blockers = items.filter((i) => i.status === 'DISPUTED' || i.status === 'VOID_REQUESTED').length;
  const rupees = (total / 100).toFixed(2);
  const activeUpiId = upiId || config.upiId;
  const upiUri = activeUpiId ?
    `upi://pay?pa=${encodeURIComponent(activeUpiId)}&pn=${encodeURIComponent(config.upiName)}` +
    `&am=${rupees}&cu=INR` : null;
  return { lines: consolidate(items), total, ...charges, itemCount: t.confirmedCount, memberCount: n, perMember, sponsorPays, partySize, blockers, upiUri, ...t };
}

// Receipt lines: the same item at the same price is merged across batches ("Beer x4").
export function consolidate(items) {
  const map = new Map();
  for (const i of items) {
    if (i.status !== 'CONFIRMED') continue;
    const key = `${i.nameSnapshot}|${i.priceSnapshot}|${i.offerSnapshot?.id || ""}|${i.offerSnapshot?.label || ""}`;
    const line = map.get(key) || { name: i.nameSnapshot, price: i.priceSnapshot, qty: 0, amount: 0, discount: 0, offer: i.offerSnapshot || null };
    line.qty += i.qty;
    line.amount += lineAmount(i);
    line.discount += i.discountSnapshot || 0;
    map.set(key, line);
  }
  return [...map.values()].sort((a, b) => b.amount - a.amount);
}

// Use audit timestamps, never order-entry or waiter-verification times.
// For individually confirmed items, the round time is its latest confirmation.
export async function buildBillRounds(sessionId, items, db = prisma) {
  const [rounds, logs] = await Promise.all([
    db.round.findMany({ where: { sessionId, status: 'CLAIMED' }, orderBy: [{ claimedAt: 'asc' }, { id: 'asc' }] }),
    db.auditLog.findMany({ where: { sessionId, action: { in: ['ITEM_CONFIRMED', 'ITEM_RESOLVED', 'ITEM_VOID_REJECTED'] } }, orderBy: { createdAt: 'asc' } }),
  ]);
  const confirmedAt = new Map();
  for (const log of logs) {
    if (log.data?.to === 'CONFIRMED') confirmedAt.set(log.data.itemId, log.createdAt);
  }
  const groups = rounds.map((r, i) => ({ id: r.id, n: i + 1, name: `Round ${i + 1}` }));
  if (items.some((i) => i.status === 'CONFIRMED' && !rounds.some((r) => r.id === i.roundId))) {
    groups.push({ id: null, n: null, name: 'Other items' });
  }
  return groups.map((r) => {
    const members = items.filter((i) => i.status === 'CONFIRMED' && (r.id ? i.roundId === r.id : !rounds.some((round) => round.id === i.roundId)));
    const times = members.map((i) => confirmedAt.get(i.id)).filter(Boolean);
    const lines = consolidate(members);
    return { ...r, confirmedAt: times.length ? new Date(Math.max(...times.map(Number))) : null, lines, total: lines.reduce((sum, l) => sum + l.amount, 0) };
  }).filter((r) => r.lines.length);
}

const pad = (n) => String(n).padStart(2, '0');
export const billNumber = (s) => `EB-${String(s.createdAt.getFullYear()).slice(2)}${pad(s.createdAt.getMonth() + 1)}${pad(s.createdAt.getDate())}-${s.id.slice(-6).toUpperCase()}`;

// Everything a printed bill / waiter payment screen needs. CONFIRMED items only (rule 10); amounts are server-side.
export async function buildPrintableBill(sessionId, db = prisma) {
  const s = await db.session.findUnique({ where: { id: sessionId }, include: { table: true, booking: true, items: { orderBy: { createdAt: 'asc' } }, members: true } });
  if (!s) throw new HttpError(404, 'Session not found');
  const [settings, activePrinters] = await Promise.all([
    getBillingSettings(db),
    listPrinters(db, { activeOnly: true }),
  ]);
  const printerConfigured = activePrinters.length > 0 || !!settings.printerIp;
  const printerWidth = activePrinters[0]?.paperWidth || settings.printerWidth || 80;
  if (s.receiptSnapshot) return { ...s.receiptSnapshot, printerConfigured, printerWidth };
  const { upiId } = settings;
  const bill = computeBill(s.items, s.members.filter((m) => m.approved).length, { partySize: s.booking?.partySize, sponsorPays: s.booking?.sponsorPays, discountPercent: s.discountPercent, billingSettings: s.billingSettings, upiId });
  const names = await tableNames(db);
  const waiters = await db.staff.findMany({ where: { id: { in: [...new Set(s.items.map((i) => i.addedByStaffId))] } }, select: { name: true } });
  return {
    business: config.business,
    billNo: billNumber(s),
    session: {
      id: s.id, table: s.table.name, seats: s.booking?.seats ?? [], layout: s.booking ? layoutOf(s.booking, names) : [], customerName: s.booking?.customerName ?? null,
      status: s.status, billingGeneratedAt: s.billingGeneratedAt, createdAt: s.createdAt, closedAt: s.closedAt, paymentMethod: s.paymentMethod, paidTotal: s.paidTotal,
    },
    waiters: waiters.map((w) => w.name),
    rounds: await buildBillRounds(sessionId, s.items, db),
    ...bill,
    receiptLines: s.items.filter(i => i.status === 'CONFIRMED').map(i => ({ name: i.nameSnapshot, qty: i.qty, price: i.priceSnapshot, amount: lineAmount(i), discount: i.discountSnapshot || 0, offer: i.offerSnapshot || null })),
    lines: bill.lines, total: bill.total, itemCount: bill.itemCount, memberCount: bill.memberCount, perMember: bill.perMember, sponsorPays: bill.sponsorPays, partySize: bill.partySize,
    pendingCount: bill.pendingCount, blockers: bill.blockers,
    printerConfigured,
    printerWidth,
    upiUri: bill.upiUri, // for the WAITER's payment screen only; never sent to customers
  };
}
