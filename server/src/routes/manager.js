import { saveOffer, lineAmount, publicPricing } from '../services/offerService.js';
import { getBillingSettings } from '../services/billingSettings.js';
import { buildEscPosTestPage, sendToWifiPrinter } from '../services/printerService.js';
import { Router, raw } from 'express';
import { exportWorkbook, importWorkbook } from '../services/menuWorkbook.js';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { platformDb, prisma } from '../db.js';
import { currentTenant } from '../tenantContext.js';
import { computeBarBillingStatus } from '../services/billingStatus.js';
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
import { publishSession, publishStaff, publishMenu, publishWaiters } from '../socket/index.js';

import { lockMenu, listCategories, requireCategory, checkDuplicate, sortMenu } from '../services/menuService.js';

import { buildDashboard, dashboardRange } from '../services/dashboardService.js';
import { buildPredictions } from '../services/predictionService.js';
import { buildBusinessInsights } from '../services/businessInsightsService.js';

const router = Router();
router.get('/admin/offers', ...requireManager, asyncHandler(async (_req, res) => {
  res.json({ offers: await prisma.offer.findMany({ orderBy: { createdAt: 'desc' } }), timezone: 'Asia/Kolkata' });
}));
router.post('/admin/offers', ...requireManager, asyncHandler(async (req, res) => {
  const offer = await saveOffer(req.staff, req.body);
  publishMenu(); publishStaff(); res.status(201).json({ offer });
}));
router.patch('/admin/offers/:id', ...requireManager, asyncHandler(async (req, res) => {
  const { version, ...input } = z.object({ version: z.number().int().positive() }).passthrough().parse(req.body);
  const offer = await saveOffer(req.staff, input, req.params.id, version);
  publishMenu(); publishStaff(); res.json({ offer });
}));
const taxSettingsBody = z.object({
  gstEnabled: z.boolean(),
  gstRate: z.number().min(0).max(100),
  vatEnabled: z.boolean(),
  vatRate: z.number().min(0).max(100),
  upiId: z.string().trim().refine((v) => v === '' || (v.includes('@') && !/\s/.test(v)), 'Enter a valid UPI ID (e.g. name@bank)').optional(),
  showPricesInCustomerApp: z.boolean().optional(),
  printerIp: z.string().trim().refine((v) => v === '' || /^(\d{1,3}\.){3}\d{1,3}$|^[a-zA-Z0-9.-]+$/.test(v), 'Enter a valid printer IP or hostname').optional(),
  printerPort: z.number().int().min(1).max(65535).optional(),
  printerWidth: z.union([z.literal(58), z.literal(80)]).optional(),
}).strict();
router.get('/admin/billing-settings', ...requireManager, asyncHandler(async (req,res) => res.json(await getBillingSettings())));
router.patch('/admin/billing-settings', ...requireManager, asyncHandler(async (req,res) => {
  const data = taxSettingsBody.parse(req.body);
  await prisma.$transaction(async tx => {
    await tx.billingSettings.upsert({ where: { id: 'default' }, create: { id: 'default', ...data }, update: data });
    await audit(tx, { actorType: 'MANAGER', actorId: req.staff.id, action: 'BILLING_SETTINGS_CHANGED', data });
  });
  const activeSessions = await prisma.session.findMany({ where: { status: { in: ['OPEN', 'BILLING'] } }, select: { id: true } });
  await Promise.all(activeSessions.map((s) => publishSession(s.id)));
  res.json(await getBillingSettings());
}));
router.post('/admin/billing-settings/test-print', ...requireManager, asyncHandler(async (req, res) => {
  const saved = await getBillingSettings();
  const body = z.object({
    printerIp: z.string().trim().optional(),
    printerPort: z.number().int().min(1).max(65535).optional(),
    printerWidth: z.union([z.literal(58), z.literal(80)]).optional(),
  }).strict().parse(req.body ?? {});
  const ip = body.printerIp ?? saved.printerIp;
  const port = body.printerPort ?? saved.printerPort ?? 9100;
  const width = body.printerWidth ?? saved.printerWidth ?? 80;
  const barName = req.tenant?.name || config.business?.name || 'SmartSip';
  await sendToWifiPrinter({ ip, port, payload: buildEscPosTestPage(width, barName) });
  res.json({ ok: true, ip, port, width });
}));
const reason = z.string().trim().min(1).max(300);

router.get('/admin/dashboard', ...requireManager, asyncHandler(async (req, res) => {
  const query = z.object({
    period: z.enum(['today', 'yesterday', 'week', 'month', 'custom']).default('today'),
    from: z.string().optional(), to: z.string().optional(), waiterId: z.string().min(1).optional(),
  }).parse(req.query);
  res.json(await buildDashboard(query));
}));

router.get('/admin/predictions', ...requireManager, asyncHandler(async (req, res) => {
  const query = z.object({
    days: z.coerce.number().int().min(7).max(365).default(90),
    month: z.string().regex(/^\d{4}-\d{2}$/).optional(),
  }).parse(req.query);
  res.json(await buildPredictions(query));
}));

router.get('/admin/insights', ...requireManager, asyncHandler(async (req, res) => {
  const query = z.object({
    days: z.coerce.number().int().min(7).max(365).default(90),
  }).parse(req.query);
  res.json(await buildBusinessInsights(query));
}));

const waiterName = z.string().trim().min(1).max(40);
const waiterPin = z.string().regex(/^\d{4}$/, 'PIN must contain exactly 4 digits')
  .refine((v) => !['0000', '1111', '1234', '9999', '123456', '000000'].includes(v), 'Choose a less obvious PIN');
const waiterView = { id: true, name: true, active: true };

router.get('/admin/waiters', ...requireManager, asyncHandler(async (_req, res) => {
  res.json({ waiters: await prisma.staff.findMany({ where: { role: 'WAITER' }, select: waiterView, orderBy: { name: 'asc' } }) });
}));
router.post('/admin/waiters', ...requireManager, asyncHandler(async (req, res) => {
  const { name, pin } = z.object({ name: waiterName, pin: waiterPin }).strict().parse(req.body);
  const pinHash = await bcrypt.hash(pin, 10);
  const waiter = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('staff-accounts'))`;
    if (await tx.staff.findFirst({ where: { name: { equals: name, mode: 'insensitive' } } })) throw new HttpError(409, 'Staff name already exists');
    const row = await tx.staff.create({ data: { name, pinHash, role: 'WAITER' }, select: waiterView });
    await audit(tx, { actorType: 'MANAGER', actorId: req.staff.id, action: 'WAITER_CREATED', data: { waiterId: row.id, name } });
    return row;
  });
  publishWaiters();
  res.status(201).json({ waiter });
}));
router.patch('/admin/waiters/:id', ...requireManager, asyncHandler(async (req, res) => {
  const body = z.object({ name: waiterName.optional(), pin: waiterPin.optional(), active: z.boolean().optional() }).strict()
    .refine((v) => Object.keys(v).length > 0, 'No changes supplied').parse(req.body);
  const pinHash = body.pin ? await bcrypt.hash(body.pin, 10) : undefined;
  const waiter = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('staff-accounts'))`;
    const before = await tx.staff.findUnique({ where: { id: req.params.id } });
    if (!before || before.role !== 'WAITER') throw new HttpError(404, 'Waiter not found');
    if (body.name && await tx.staff.findFirst({ where: { id: { not: before.id }, name: { equals: body.name, mode: 'insensitive' } } })) throw new HttpError(409, 'Staff name already exists');
    const row = await tx.staff.update({ where: { id: before.id }, data: {
      ...(body.name !== undefined && { name: body.name }), ...(body.active !== undefined && { active: body.active }),
      ...(pinHash && { pinHash }), tokenVersion: { increment: 1 },
    }, select: waiterView });
    await audit(tx, { actorType: 'MANAGER', actorId: req.staff.id, action: 'WAITER_UPDATED',
      data: { waiterId: row.id, name: row.name, active: row.active, pinReset: !!pinHash } });
    return row;
  });
  publishWaiters(waiter.id);
  res.json({ waiter });
}));

router.get('/admin/disputes', ...requireManager, asyncHandler(async (_req, res) => {
  const rows = await prisma.orderItem.findMany({
    where: { status: 'DISPUTED', session: { status: { in: ['OPEN', 'BILLING'] } } },
    include: { session: { include: { table: true } } },
    orderBy: { createdAt: 'asc' },
  });
  res.json({
    disputes: rows.map((i) => ({
      id: i.id, name: i.nameSnapshot, price: i.priceSnapshot, ...publicPricing(i), qty: i.qty, type: i.typeSnapshot, waiterNote: i.waiterNote,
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

router.delete('/admin/sessions/:id', ...requireManager, asyncHandler(async (req, res) => {
  const s = await prisma.session.findUnique({ where: { id: req.params.id } });
  if (!s) throw new HttpError(404, 'Session not found');
  await prisma.$transaction(async (tx) => {
    const roundWhere = s.bookingId ? { OR: [{ sessionId: s.id }, { bookingId: s.bookingId }] } : { sessionId: s.id };
    const roundIds = (await tx.round.findMany({ where: roundWhere, select: { id: true } })).map((r) => r.id);
    await tx.orderItem.deleteMany({ where: { OR: [{ sessionId: s.id }, ...(roundIds.length ? [{ roundId: { in: roundIds } }] : [])] } });
    await tx.member.deleteMany({ where: { sessionId: s.id } });
    await tx.auditLog.deleteMany({ where: { sessionId: s.id } });
    await tx.round.deleteMany({ where: roundWhere });
    await tx.session.delete({ where: { id: s.id } });
    if (s.bookingId) await tx.booking.delete({ where: { id: s.bookingId } });
    await audit(tx, { actorType: 'MANAGER', actorId: req.staff.id, action: 'SESSION_DELETED', data: { sessionId: s.id, tableId: s.tableId, status: s.status, paidTotal: s.paidTotal } });
  });
  await publishSession(s.id);
  publishStaff();
  res.json({ ok: true });
}));

// Orders are visible to managers before a customer creates a session by scanning.
router.get('/admin/bookings', ...requireManager, asyncHandler(async (req, res) => {
  const q = z.object({ cursor: z.string().optional(), tableId: z.string().optional(), waiterId: z.string().optional(), status: z.enum(['ACTIVE', 'CLOSED']).optional(), from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }).parse(req.query);
  if (q.from && q.to && q.from > q.to) throw new HttpError(400, 'From date must be on or before To date');
  const where = { session: { is: null }, rounds: { some: { sentAt: { not: null } } } };
  if (q.tableId) where.OR = [{ tableId: q.tableId }, { extraTables: { array_contains: [{ tableId: q.tableId }] } }];
  if (q.waiterId) where.createdByStaffId = q.waiterId;
  if (q.status) where.status = q.status === 'ACTIVE' ? 'ACTIVE' : { in: ['CLOSED', 'CANCELLED'] };
  if (q.from || q.to) where.createdAt = { ...(q.from && { gte: new Date(`${q.from}T00:00:00+05:30`) }), ...(q.to && { lt: new Date(new Date(`${q.to}T00:00:00+05:30`).getTime() + 86400000) }) };
  const page = await prisma.booking.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 101, ...(q.cursor ? { cursor: { id: q.cursor }, skip: 1 } : {}), include: { table: true, rounds: { orderBy: { createdAt: 'asc' }, include: { items: true } } } });
  const rows = page.slice(0, 100);
  const staff = await prisma.staff.findMany({ select: { id: true, name: true } });
  const names = await tableNames();
  const logs = rows.length ? await prisma.auditLog.findMany({ where: { action: 'BOOKING_CLOSED_BY_MANAGER', OR: rows.map(b => ({ data: { path: ['bookingId'], equals: b.id } })) }, orderBy: { createdAt: 'desc' } }) : [];
  res.json({ nextCursor: page.length > 100 ? rows.at(-1).id : null, bookings: rows.map(b => ({
    id: b.id, table: b.table.name, layout: layoutOf(b, names), customerName: b.customerName, createdAt: b.createdAt, status: b.status,
    waiter: staff.find(w => w.id === b.createdByStaffId)?.name || 'Staff',
    closure: logs.find(l => l.data?.bookingId === b.id)?.data || null,
    rounds: b.rounds.map((r, n) => ({ id: r.id, n: n + 1, status: r.status, sentAt: r.sentAt, items: r.items.map(i => ({ id: i.id, name: i.nameSnapshot, qty: i.qty, status: i.status, note: i.waiterNote, amount: lineAmount(i) })) })),
  })) });
}));

router.post('/admin/bookings/:id/close', ...requireManager, asyncHandler(async (req, res) => {
  const { reason: why } = z.object({ reason }).strict().parse(req.body);
  await prisma.$transaction(async tx => {
    const id = req.params.id;
    // The same lock protects customer scans and waiter edits.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${id}))`;
    const b = await tx.booking.findUnique({ where: { id }, include: { session: true } });
    if (!b) throw new HttpError(404, 'Booking not found');
    if (b.session) throw new HttpError(409, 'Customer has started this session. Refresh and open its bill to close it.');
    if (b.status !== 'ACTIVE') throw new HttpError(409, 'This booking is already closed');
    await tx.booking.update({ where: { id }, data: { status: 'CLOSED' } });
    await audit(tx, { actorType: 'MANAGER', actorId: req.staff.id, action: 'BOOKING_CLOSED_BY_MANAGER', data: { bookingId: id, reason: why, manager: req.staff.name, closedAt: new Date().toISOString() } });
  });
  publishStaff();
  res.json({ ok: true });
}));

// Bill history: filter by waiter / table / status / India calendar date range.
router.get('/admin/sessions', ...requireManager, asyncHandler(async (req, res) => {
  const q = z.object({
    cursor: z.string().min(1).optional(),
    sessionId: z.string().optional(),
    tableId: z.string().optional(),
    waiterId: z.string().min(1).optional(),
    status: z.enum(['OPEN', 'BILLING', 'CLOSED', 'ACTIVE', 'PAID']).optional(),
    payment: z.enum(['ESCAPED']).optional(),
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  }).parse(req.query);
  const where = {};
  if (q.sessionId) where.id = q.sessionId;
  if (q.tableId) where.tableId = q.tableId;
  // A session belongs to a waiter who seated the party or added any of its orders.
  if (q.waiterId) where.OR = [
    { booking: { is: { createdByStaffId: q.waiterId } } },
    { items: { some: { addedByStaffId: q.waiterId } } },
  ];
  if (q.from && q.to && q.from > q.to) throw new HttpError(400, 'From date must be on or before To date');
  if (q.payment) where.paymentMethod = q.payment;
  if (q.status) where.status = q.status === 'ACTIVE' ? { in: ['OPEN', 'BILLING'] } : q.status === 'PAID' ? 'CLOSED' : q.status;
  if (q.status === 'PAID') where.paymentMethod = { in: ['CASH', 'UPI', 'CARD', 'CUSTOMER_REPORTED'] };
  if (q.from || q.to) where.createdAt = { ...(q.from && { gte: new Date(`${q.from}T00:00:00+05:30`) }), ...(q.to && { lt: new Date(new Date(`${q.to}T00:00:00+05:30`).getTime() + 86_400_000) }) };
  const page = await prisma.session.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 31, ...(q.cursor ? { cursor: { id: q.cursor }, skip: 1 } : {}), include: { table: true, booking: true, items: true, members: true } });
  const rows = page.slice(0, 30);
  const ids = rows.map((s) => s.id);
  const [fast, repeat, reports, names] = await Promise.all([fastConfirmCounts(ids), repeatOwnerCounts(14), reportCounts(ids), tableNames()]);
  res.json({
    nextCursor: page.length > 30 ? rows.at(-1).id : null,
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
  const bill = s.receiptSnapshot || computeBill(s.items, s.members.filter((m) => m.approved).length, { partySize: s.booking?.partySize, sponsorPays: s.booking?.sponsorPays, discountPercent: s.discountPercent, billingSettings: s.billingSettings });
  const [fast, repeat, reports, names] = await Promise.all([fastConfirmCounts([s.id]), repeatOwnerCounts(14), reportCounts([s.id]), tableNames()]);
  res.json({
    flags: flagsFor(s, { fast, repeat }), reports: reports[s.id] || 0,
    session: {
      id: s.id, table: s.table.name, seats: s.booking?.seats ?? [], layout: s.booking ? layoutOf(s.booking, names) : [], partySize: s.booking?.partySize ?? null, sponsorPays: s.booking?.sponsorPays ?? false, customerName: s.booking?.customerName ?? null, customerPhone: s.booking?.customerPhone ?? null,
      status: s.status, createdAt: s.createdAt, closedAt: s.closedAt, paymentMethod: s.paymentMethod, paidTotal: s.paidTotal, unpaidTotal: s.unpaidTotal,
      members: s.members.filter((m) => m.approved).map((m) => m.name),
    },
    bill: { ...bill, upiUri: undefined, rounds: bill.rounds || await buildBillRounds(s.id, s.items) },
    notBilled: s.items.filter((i) => i.status !== 'CONFIRMED').map((i) => ({ name: i.nameSnapshot, qty: i.qty, price: i.priceSnapshot, ...publicPricing(i), status: i.status })),
    batches: s.rounds.map((r, n) => ({ id: r.id, n: n + 1, claimedAt: r.claimedAt, verifiedAt: r.ackedAt, items: s.items.filter((i) => i.roundId === r.id).map((i) => ({ name: i.nameSnapshot, qty: i.qty, price: i.priceSnapshot, ...publicPricing(i), status: i.status, by: who[i.addedByStaffId] || '—', note: i.waiterNote })) })),
  });
}));

// Fraud signals per waiter: how often customers reject what they add, voids, escaped tabs, manual verifies.
router.get('/admin/reports/waiters', ...requireManager, asyncHandler(async (req, res) => {
  const q = z.object({ days: z.coerce.number().int().min(1).max(90).optional() }).parse(req.query);
  const week = dashboardRange({ period: 'week' });
  const start = q.days ? new Date(Date.now() - q.days * 86_400_000) : week.start;
  const end = q.days ? new Date() : week.end;
  const [staff, items, logs] = await Promise.all([
    prisma.staff.findMany({ where: { role: 'WAITER' }, select: { id: true, name: true } }),
    prisma.orderItem.findMany({ where: { createdAt: { gte: start, lt: end }, NOT: { sessionId: null } }, select: { id: true, sessionId: true, addedByStaffId: true, qty: true, priceSnapshot: true, discountSnapshot: true, status: true } }),
    prisma.auditLog.findMany({ where: { createdAt: { gte: start, lt: end }, action: { in: ['ITEM_DISPUTED', 'ITEM_REJECTED', 'ITEM_VOID_REQUESTED', 'SESSION_ESCAPED', 'ROUND_ACKNOWLEDGED'] } }, select: { action: true, actorId: true, data: true } }),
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
      id: w.id, name: w.name, itemsAdded: mine.length, billed: mine.filter((i) => i.status === 'CONFIRMED').reduce((n, i) => n + lineAmount(i), 0),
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
  res.json({ days: q.days ?? week.days, range: { from: week.from, to: week.to }, waiters: rows });
}));

// ---- Menu management (manager only). Items are never deleted, only disabled; old orders keep their price snapshot. ----
const menuBody = {
  sortOrder: z.number().int().min(0).max(100000).default(0),
  description: z.string().trim().max(1000).default(''),
  type: z.enum(['BAR', 'FOOD', 'BEVERAGES', 'TOBACCO']).optional(),
  origin: z.enum(['LOCAL', 'IMPORTED', 'NOT_APPLICABLE']).default('NOT_APPLICABLE'),
  name: z.string().trim().min(1).max(60),
  price: z.number().int().min(1).max(10_000_000), // paise
  category: z.string().trim().min(1).max(30),
  size: z.string().trim().max(30).default(''),
};

router.get('/admin/menu/workbook', ...requireManager, asyncHandler(async (req, res) => {
  const sample = req.query.sample === 'true';
  const buffer = await exportWorkbook(sample);
  res.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.set('Content-Disposition', `attachment; filename="menu-${sample ? 'sample' : 'export'}.xlsx"`);
  res.set('Cache-Control', 'no-store');
  res.send(Buffer.from(buffer));
}));

router.post('/admin/menu/import', ...requireManager, raw({ type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', limit: '2mb' }), asyncHandler(async (req, res) => {
  const result = await importWorkbook(req.staff, req.body);
  if (!result.created && !result.updated) return res.status(422).json({ error: 'No menu rows were imported. Correct the row errors and try again.', ...result });
  publishMenu();
  res.json(result);
}));

router.get('/admin/menu', ...requireManager, asyncHandler(async (_req, res) => {
  const categories = await listCategories();
  res.json({ categories, menu: sortMenu(await prisma.menuItem.findMany(), categories) });
}));

router.post('/admin/menu', ...requireManager, asyncHandler(async (req, res) => {
  const body = z.object(menuBody).strict().parse(req.body);
  const item = await prisma.$transaction(async (tx) => {
    await lockMenu(tx);
    const category = await requireCategory(tx, body.category);
    if (body.type && body.type !== category.type) throw new HttpError(400, 'Category does not match the selected type');
    body.type = category.type;
    if (body.type === 'FOOD') body.origin = 'NOT_APPLICABLE';
    await checkDuplicate(tx, body);
    const created = await tx.menuItem.create({ data: body });
    await audit(tx, { actorType: 'MANAGER', actorId: req.staff.id, action: 'MENU_ITEM_CREATED', data: { menuItemId: created.id, ...body } });
    return created;
  });
  publishMenu();
  res.status(201).json({ id: item.id });
}));

router.post('/admin/menu/availability', ...requireManager, asyncHandler(async (req, res) => {
  const { ids, active } = z.object({ ids: z.array(z.string().min(1)).min(1).max(100), active: z.boolean() }).strict().parse(req.body);
  await prisma.$transaction(async (tx) => {
    await lockMenu(tx);
    const rows = await tx.menuItem.findMany({ where: { id: { in: ids } } });
    if (rows.length !== new Set(ids).size) throw new HttpError(404, 'Menu item not found');
    await tx.menuItem.updateMany({ where: { id: { in: ids } }, data: { active } });
    await audit(tx, { actorType: 'MANAGER', actorId: req.staff.id, action: 'MENU_STOCK_UPDATED', data: { ids, active } });
  });
  publishMenu();
  res.json({ ok: true });
}));

router.patch('/admin/menu/:id', ...requireManager, asyncHandler(async (req, res) => {
  const patch = z.object({ ...menuBody, active: z.boolean() }).partial().strict().parse(req.body);
  await prisma.$transaction(async (tx) => {
    await lockMenu(tx);
    const before = await tx.menuItem.findUnique({ where: { id: req.params.id } });
    if (!before) throw new HttpError(404, 'Menu item not found');
    const category = await requireCategory(tx, patch.category || before.category);
    if (patch.type && patch.type !== category.type) throw new HttpError(400, 'Category does not match the selected type');
    patch.type = category.type;
    if (patch.type === 'FOOD') patch.origin = 'NOT_APPLICABLE';
    if (patch.price !== undefined) patch.priceNote = '';
    await checkDuplicate(tx, { ...before, ...patch }, before.id);
    await tx.menuItem.update({ where: { id: before.id }, data: patch });
    await audit(tx, { actorType: 'MANAGER', actorId: req.staff.id, action: 'MENU_ITEM_UPDATED', data: { menuItemId: before.id, from: { name: before.name, price: before.price, category: before.category, size: before.size, active: before.active }, patch } });
  });
  publishMenu();
  res.json({ ok: true });
}));

// Categories are managed separately; disabling one preserves every item and order.
router.get('/admin/categories', ...requireManager, asyncHandler(async (_req, res) => {
  res.json({ categories: await listCategories() });
}));
const categoryBody = z.object({ sortOrder: z.number().int().min(0).max(100000).default(0), type: z.enum(['BAR', 'FOOD', 'BEVERAGES', 'TOBACCO']).default('BAR'), name: z.string().trim().min(1).max(30), active: z.boolean().optional() }).strict();
router.post('/admin/categories', ...requireManager, asyncHandler(async (req, res) => {
  const body = categoryBody.parse(req.body);
  const row = await prisma.$transaction(async (tx) => {
    await lockMenu(tx);
    if (await tx.menuCategory.findFirst({ where: { name: { equals: body.name, mode: 'insensitive' } } })) throw new HttpError(409, 'Category already exists');
    const created = await tx.menuCategory.create({ data: body });
    await audit(tx, { actorType: 'MANAGER', actorId: req.staff.id, action: 'MENU_CATEGORY_CREATED', data: body });
    return created;
  });
  publishMenu();
  res.status(201).json({ id: row.id });
}));
router.patch('/admin/categories/:id', ...requireManager, asyncHandler(async (req, res) => {
  const patch = categoryBody.partial().parse(req.body);
  await prisma.$transaction(async (tx) => {
    await lockMenu(tx);
    const before = await tx.menuCategory.findUnique({ where: { id: req.params.id } });
    if (!before) throw new HttpError(404, 'Category not found');
    if (patch.name && await tx.menuCategory.findFirst({ where: { id: { not: before.id }, name: { equals: patch.name, mode: 'insensitive' } } })) throw new HttpError(409, 'Category already exists');
    await tx.menuCategory.update({ where: { id: before.id }, data: patch });
    await tx.menuItem.updateMany({ where: { category: before.name }, data: { ...(patch.name && { category: patch.name }), ...(patch.type && { type: patch.type }), ...(patch.type === 'FOOD' && { origin: 'NOT_APPLICABLE' }) } });
    await audit(tx, { actorType: 'MANAGER', actorId: req.staff.id, action: 'MENU_CATEGORY_UPDATED', data: { categoryId: before.id, from: before, patch } });
  });
  publishMenu();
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
  const { sessionId, cursor } = z.object({ sessionId: z.string().optional(), cursor: z.string().min(1).optional() }).parse(req.query);
  const page = await prisma.auditLog.findMany({
    where: sessionId ? { sessionId } : {},
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: 31,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    include: { session: { include: { table: true } } },
  });
  const logs = page.slice(0, 30);
  res.json({
    nextCursor: page.length > 30 ? logs.at(-1).id : null,
    logs: logs.map(({ session, ...l }) => ({ ...l, table: session?.table.name ?? null })),
  });
}));

router.get('/admin/platform-payment', ...requireManager, asyncHandler(async (_req, res) => {
  const barId = currentTenant()?.bar?.id;
  const bar = barId
    ? await platformDb.bar.findUnique({
        where: { id: barId },
        select: { id: true, name: true, paymentEnabled: true, freeUntil: true, nextDueDate: true, planNote: true },
      })
    : null;

  const [bankAccounts, upiIds, plans, payments] = await Promise.all([
    platformDb.platformBankAccount.findMany({ where: { active: true }, orderBy: { createdAt: 'desc' } }),
    platformDb.platformUpiId.findMany({ where: { active: true }, orderBy: { createdAt: 'desc' } }),
    platformDb.platformSubscriptionPlan.findMany({ where: { active: true }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] }),
    barId
      ? platformDb.platformPayment.findMany({
          where: { barId },
          orderBy: [{ paidAt: 'desc' }, { createdAt: 'desc' }],
        })
      : [],
  ]);

  res.json({
    plan: computeBarBillingStatus(bar),
    payments,
    bankAccounts,
    upiIds,
    plans,
  });
}));

router.post('/admin/platform-payment', ...requireManager, asyncHandler(async (req, res) => {
  const barId = currentTenant()?.bar?.id;
  if (!barId) throw new HttpError(400, 'Bar context not available');

  const body = z.object({
    amount: z.number().int().min(100, 'Enter a valid amount (at least ₹1)').max(100_000_000),
    method: z.enum(['GPAY', 'BANK_TRANSFER']),
    paidAt: z.union([z.string().datetime(), z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.literal('')]).optional(),
    reference: z.string().trim().min(4, 'Enter a valid UTR / transaction reference').max(120),
    note: z.string().trim().max(240).optional().default(''),
    proofImage: z.string().max(1_400_000)
      .refine((v) => v === '' || /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v), 'Upload a PNG, JPEG, or WebP screenshot under 1 MB')
      .optional()
      .default(''),
  }).strict().parse(req.body);

  let paidAt = new Date();
  if (body.paidAt) {
    paidAt = /^\d{4}-\d{2}-\d{2}$/.test(body.paidAt)
      ? new Date(`${body.paidAt}T12:00:00.000+05:30`)
      : new Date(body.paidAt);
    if (Number.isNaN(paidAt.getTime())) throw new HttpError(400, 'Invalid payment date');
  }

  const duplicate = await platformDb.platformPayment.findFirst({
    where: {
      barId,
      reference: { equals: body.reference, mode: 'insensitive' },
      status: { in: ['PENDING', 'APPROVED'] },
    },
    select: { id: true },
  });
  if (duplicate) {
    throw new HttpError(409, 'This UTR / reference has already been submitted');
  }

  const payment = await platformDb.platformPayment.create({
    data: {
      barId,
      amount: body.amount,
      method: body.method,
      status: 'PENDING',
      paidAt,
      reference: body.reference,
      note: body.note,
      proofImage: body.proofImage,
      submittedBy: req.staff?.username || 'manager',
    },
  });

  res.status(201).json({ payment });
}));

export default router;
