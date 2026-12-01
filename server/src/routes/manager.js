import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { HttpError, asyncHandler } from '../errors.js';
import { audit } from '../services/audit.js';
import { requireManager } from '../middleware/requireStaff.js';
import * as items from '../services/itemService.js';
import * as sessions from '../services/sessionService.js';
import * as rounds from '../services/roundService.js';
import { computeBill, totals, buildBillRounds } from '../services/billService.js';
import { fastConfirmCounts, flagsFor, repeatOwnerCounts, reportCounts, REPEAT_OWNER_MIN } from '../services/detectionService.js';
import { layoutOf, tableNames } from '../services/layout.js';
import * as tableService from '../services/tableService.js';
import { publishSession, publishStaff } from '../socket/index.js';

const router = Router();
const reason = z.string().trim().min(1).max(300);

router.get('/admin/disputes', ...requireManager, asyncHandler(async (_req, res) => {
  const rows = await prisma.orderItem.findMany({
    where: { status: 'DISPUTED', session: { status: { in: ['OPEN', 'BILLING'] } } },
    include: { session: { include: { table: true } } },
    orderBy: { createdAt: 'asc' },
  });
  res.json({
    disputes: rows.map((i) => ({
      id: i.id, name: i.nameSnapshot, price: i.priceSnapshot, qty: i.qty, waiterNote: i.waiterNote,
      createdAt: i.createdAt, sessionId: i.sessionId, table: i.session.table.name, sessionStatus: i.session.status,
    })),
  });
}));

router.post('/admin/items/:id/resolve', ...requireManager, asyncHandler(async (req, res) => {
  const body = z.object({ toStatus: z.enum(['CONFIRMED', 'VOIDED']), reason }).strict().parse(req.body);
  const sessionId = await items.resolveDispute(req.staff, req.params.id, body.toStatus, body.reason);
  await publishSession(sessionId);
  res.json({ ok: true });
}));

router.post('/admin/sessions/:id/reset', ...requireManager, asyncHandler(async (req, res) => {
  const body = z.object({ reason }).strict().parse(req.body);
  await sessions.resetSession(req.staff, req.params.id, body.reason);
  await publishSession(req.params.id);
  res.json({ ok: true });
}));

router.post('/admin/rounds/:id/verify', ...requireManager, asyncHandler(async (req, res) => {
  const { reason: why } = z.object({ reason: z.string().trim().min(3).max(200) }).strict().parse(req.body);
  const round = await rounds.verifyRoundByManager({ id: req.staff.id }, req.params.id, why);
  await publishSession(round.sessionId);
  res.json({ ok: true });
}));

router.post('/admin/sessions/:id/escaped', ...requireManager, asyncHandler(async (req, res) => {
  const { reason: why } = z.object({ reason: z.string().trim().min(3).max(200) }).strict().parse(req.body);
  await sessions.closeAsEscaped({ type: 'MANAGER', id: req.staff.id, label: req.staff.name }, req.params.id, why);
  await publishSession(req.params.id);
  res.json({ ok: true });
}));

router.post('/admin/sessions/:id/close', ...requireManager, asyncHandler(async (req, res) => {
  const { method } = z.object({ method: z.enum(['CASH', 'UPI', 'CARD']) }).strict().parse(req.body ?? {});
  await sessions.closeSession({ type: 'MANAGER', id: req.staff.id, label: req.staff.name }, req.params.id, method);
  await publishSession(req.params.id);
  res.json({ ok: true });
}));

// Bill history: filter by table / status / date range.
router.get('/admin/sessions', ...requireManager, asyncHandler(async (req, res) => {
  const q = z.object({
    tableId: z.string().optional(),
    status: z.enum(['OPEN', 'BILLING', 'CLOSED', 'ACTIVE']).optional(),
    payment: z.enum(['ESCAPED']).optional(),
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  }).parse(req.query);
  const where = {};
  if (q.tableId) where.tableId = q.tableId;
  if (q.payment) where.paymentMethod = q.payment;
  if (q.status) where.status = q.status === 'ACTIVE' ? { in: ['OPEN', 'BILLING'] } : q.status;
  if (q.from || q.to) where.createdAt = { ...(q.from && { gte: new Date(`${q.from}T00:00:00`) }), ...(q.to && { lt: new Date(new Date(`${q.to}T00:00:00`).getTime() + 86_400_000) }) };
  const rows = await prisma.session.findMany({ where, orderBy: { createdAt: 'desc' }, take: 100, include: { table: true, booking: true, items: true, members: true } });
  const ids = rows.map((s) => s.id);
  const [fast, repeat, reports, names] = await Promise.all([fastConfirmCounts(ids), repeatOwnerCounts(14), reportCounts(ids), tableNames()]);
  res.json({
    sessions: rows.map((s) => ({
      flags: flagsFor(s, { fast, repeat }), reports: reports[s.id] || 0,
      id: s.id, table: s.table.name, tableId: s.tableId, seats: s.booking?.seats ?? [], layout: s.booking ? layoutOf(s.booking, names) : [], partySize: s.booking?.partySize ?? null, sponsorPays: s.booking?.sponsorPays ?? false, customerName: s.booking?.customerName ?? null, customerPhone: s.booking?.customerPhone ?? null,
      status: s.status, createdAt: s.createdAt, closedAt: s.closedAt, paymentMethod: s.paymentMethod, paidTotal: s.paidTotal, unpaidTotal: s.unpaidTotal,
      members: s.members.filter((m) => m.approved).length, totals: totals(s.items),
      unresolved: s.items.filter((i) => i.status === 'DISPUTED' || i.status === 'VOID_REQUESTED').length,
    })),
  });
}));

// One session's full bill: consolidated receipt + everything that did NOT make it onto the bill.
router.get('/admin/sessions/:id/bill', ...requireManager, asyncHandler(async (req, res) => {
  const s = await prisma.session.findUnique({
    where: { id: req.params.id },
    include: { table: true, booking: true, items: { orderBy: { createdAt: 'asc' } }, members: true, rounds: { orderBy: { claimedAt: 'asc' } } },
  });
  if (!s) throw new HttpError(404, 'Session not found');
  const staff = await prisma.staff.findMany({ where: { id: { in: [...new Set(s.items.map((i) => i.addedByStaffId))] } }, select: { id: true, name: true } });
  const who = Object.fromEntries(staff.map((x) => [x.id, x.name]));
  const bill = computeBill(s.items, s.members.filter((m) => m.approved).length, { partySize: s.booking?.partySize, sponsorPays: s.booking?.sponsorPays });
  const [fast, repeat, reports, names] = await Promise.all([fastConfirmCounts([s.id]), repeatOwnerCounts(14), reportCounts([s.id]), tableNames()]);
  res.json({
    flags: flagsFor(s, { fast, repeat }), reports: reports[s.id] || 0,
    session: {
      id: s.id, table: s.table.name, seats: s.booking?.seats ?? [], layout: s.booking ? layoutOf(s.booking, names) : [], partySize: s.booking?.partySize ?? null, sponsorPays: s.booking?.sponsorPays ?? false, customerName: s.booking?.customerName ?? null, customerPhone: s.booking?.customerPhone ?? null,
      status: s.status, createdAt: s.createdAt, closedAt: s.closedAt, paymentMethod: s.paymentMethod, paidTotal: s.paidTotal, unpaidTotal: s.unpaidTotal,
      members: s.members.filter((m) => m.approved).map((m) => m.name),
    },
    bill: { rounds: await buildBillRounds(s.id, s.items), lines: bill.lines, total: bill.total, itemCount: bill.itemCount, memberCount: bill.memberCount, perMember: bill.perMember },
    notBilled: s.items.filter((i) => i.status !== 'CONFIRMED').map((i) => ({ name: i.nameSnapshot, qty: i.qty, price: i.priceSnapshot, status: i.status })),
    batches: s.rounds.map((r, n) => ({ id: r.id, n: n + 1, claimedAt: r.claimedAt, verifiedAt: r.ackedAt, items: s.items.filter((i) => i.roundId === r.id).map((i) => ({ name: i.nameSnapshot, qty: i.qty, price: i.priceSnapshot, status: i.status, by: who[i.addedByStaffId] || '—', note: i.waiterNote })) })),
  });
}));

// Fraud signals per waiter: how often customers reject what they add, voids, escaped tabs, manual verifies.
router.get('/admin/reports/waiters', ...requireManager, asyncHandler(async (req, res) => {
  const q = z.object({ days: z.coerce.number().int().min(1).max(90).default(7) }).parse(req.query);
  const since = new Date(Date.now() - q.days * 86_400_000);
  const [staff, items, logs] = await Promise.all([
    prisma.staff.findMany({ where: { role: 'WAITER' }, select: { id: true, name: true } }),
    prisma.orderItem.findMany({ where: { createdAt: { gte: since }, NOT: { sessionId: null } }, select: { id: true, sessionId: true, addedByStaffId: true, qty: true, priceSnapshot: true, status: true } }),
    prisma.auditLog.findMany({ where: { createdAt: { gte: since }, action: { in: ['ITEM_DISPUTED', 'ITEM_REJECTED', 'ITEM_VOID_REQUESTED', 'SESSION_ESCAPED', 'ROUND_ACKNOWLEDGED'] } }, select: { action: true, actorId: true, data: true } }),
  ]);
  const sessionIds = [...new Set(items.map((i) => i.sessionId))];
  const [sess, fast] = await Promise.all([prisma.session.findMany({ where: { id: { in: sessionIds } }, select: { id: true, ownerDeviceId: true } }), fastConfirmCounts(sessionIds)]);
  const sessionOwner = Object.fromEntries(sess.map((x) => [x.id, x.ownerDeviceId]));
  const byItem = Object.fromEntries(items.map((i) => [i.id, i.addedByStaffId]));
  const rows = staff.map((w) => {
    const mine = items.filter((i) => i.addedByStaffId === w.id);
    const disputed = logs.filter((l) => ['ITEM_DISPUTED', 'ITEM_REJECTED'].includes(l.action) && byItem[l.data?.itemId] === w.id).length;
    const rejectRate = mine.length ? disputed / mine.length : 0;
    const escaped = logs.filter((l) => l.action === 'SESSION_ESCAPED' && l.actorId === w.id).length;
    const row = {
      id: w.id, name: w.name, itemsAdded: mine.length, billed: mine.filter((i) => i.status === 'CONFIRMED').reduce((n, i) => n + i.priceSnapshot * i.qty, 0),
      rejectedByCustomers: disputed, rejectRate: Math.round(rejectRate * 100),
      voidRequests: logs.filter((l) => l.action === 'ITEM_VOID_REQUESTED' && l.actorId === w.id).length,
      escapedTabs: escaped, manualVerifies: logs.filter((l) => l.action === 'ROUND_ACKNOWLEDGED' && l.actorId === w.id && l.data?.manual).length,
    };
    const mySessions = [...new Set(items.filter((i) => i.addedByStaffId === w.id).map((i) => i.sessionId))];
    const owners = {};
    for (const sid of mySessions) { const od = sessionOwner[sid]; if (od) owners[od] = (owners[od] || 0) + 1; }
    const repeatOwnerDevices = Object.values(owners).filter((n) => n >= REPEAT_OWNER_MIN).length;
    const fastConfirms = mySessions.reduce((n, sid) => n + (fast[sid] || 0), 0);
    return { ...row, repeatOwnerDevices, fastConfirms, flagged: (mine.length >= 5 && rejectRate >= 0.2) || escaped >= 2 || repeatOwnerDevices > 0 || fastConfirms >= 3 };
  });
  res.json({ days: q.days, waiters: rows });
}));

// ---- Menu management (manager only). Items are never deleted, only disabled; old orders keep their price snapshot. ----
const menuBody = {
  name: z.string().trim().min(1).max(60),
  price: z.number().int().min(1).max(10_000_000), // paise
  category: z.string().trim().min(1).max(30),
};

router.get('/admin/menu', ...requireManager, asyncHandler(async (_req, res) => {
  res.json({ menu: await prisma.menuItem.findMany({ orderBy: [{ category: 'asc' }, { name: 'asc' }] }) });
}));

router.post('/admin/menu', ...requireManager, asyncHandler(async (req, res) => {
  const body = z.object(menuBody).strict().parse(req.body);
  const item = await prisma.$transaction(async (tx) => {
    const created = await tx.menuItem.create({ data: body });
    await audit(tx, { actorType: 'MANAGER', actorId: req.staff.id, action: 'MENU_ITEM_CREATED', data: { menuItemId: created.id, ...body } });
    return created;
  });
  res.status(201).json({ id: item.id });
}));

router.patch('/admin/menu/:id', ...requireManager, asyncHandler(async (req, res) => {
  const patch = z.object({ ...menuBody, active: z.boolean() }).partial().strict().parse(req.body);
  await prisma.$transaction(async (tx) => {
    const before = await tx.menuItem.findUnique({ where: { id: req.params.id } });
    if (!before) throw new HttpError(404, 'Menu item not found');
    await tx.menuItem.update({ where: { id: before.id }, data: patch });
    await audit(tx, { actorType: 'MANAGER', actorId: req.staff.id, action: 'MENU_ITEM_UPDATED', data: { menuItemId: before.id, from: { name: before.name, price: before.price, category: before.category, active: before.active }, patch } });
  });
  res.json({ ok: true });
}));

// ---- Table management (manager only) ----
const tableName = z.string().trim().min(1).max(20);
const seatCount = z.number().int().min(1).max(50);

router.get('/admin/tables', ...requireManager, asyncHandler(async (_req, res) => {
  res.json({ tables: await tableService.listTablesForAdmin() });
}));

router.post('/admin/tables', ...requireManager, asyncHandler(async (req, res) => {
  const body = z.object({ name: tableName, seats: seatCount }).strict().parse(req.body);
  const t = await tableService.createTable(req.staff, body);
  publishStaff();
  res.status(201).json({ id: t.id });
}));

router.post('/admin/tables/bulk', ...requireManager, asyncHandler(async (req, res) => {
  const body = z.object({ count: z.number().int().min(1).max(50), seats: seatCount, prefix: tableName.default('T') }).strict().parse(req.body);
  const made = await tableService.createTables(req.staff, body);
  publishStaff();
  res.status(201).json({ created: made.map((t) => t.name) });
}));

router.patch('/admin/tables/:id', ...requireManager, asyncHandler(async (req, res) => {
  const body = z.object({ name: tableName.optional(), seats: seatCount.optional(), active: z.boolean().optional() }).strict().parse(req.body);
  await tableService.updateTable(req.staff, req.params.id, body);
  publishStaff();
  res.json({ ok: true });
}));

router.get('/admin/audit', ...requireManager, asyncHandler(async (req, res) => {
  const { sessionId } = z.object({ sessionId: z.string().optional() }).parse(req.query);
  const logs = await prisma.auditLog.findMany({
    where: sessionId ? { sessionId } : {},
    orderBy: { createdAt: 'desc' },
    take: 300,
    include: { session: { include: { table: true } } },
  });
  res.json({ logs: logs.map(({ session, ...l }) => ({ ...l, table: session?.table.name ?? null })) });
}));

export default router;
