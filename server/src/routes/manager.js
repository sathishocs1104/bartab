import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { HttpError, asyncHandler } from '../errors.js';
import { audit } from '../services/audit.js';
import { requireManager } from '../middleware/requireStaff.js';
import * as items from '../services/itemService.js';
import * as sessions from '../services/sessionService.js';
import { totals } from '../services/billService.js';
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

router.post('/admin/sessions/:id/close', ...requireManager, asyncHandler(async (req, res) => {
  const { method } = z.object({ method: z.enum(['CASH', 'UPI', 'CARD']) }).strict().parse(req.body ?? {});
  await sessions.closeSession({ type: 'MANAGER', id: req.staff.id, label: req.staff.name }, req.params.id, method);
  await publishSession(req.params.id);
  res.json({ ok: true });
}));

router.get('/admin/sessions', ...requireManager, asyncHandler(async (_req, res) => {
  const rows = await prisma.session.findMany({ orderBy: { createdAt: 'desc' }, take: 50, include: { table: true, booking: true, items: true, members: true } });
  res.json({
    sessions: rows.map((s) => ({
      id: s.id, table: s.table.name, seats: s.booking?.seats ?? [], customerName: s.booking?.customerName ?? null, customerPhone: s.booking?.customerPhone ?? null, status: s.status, createdAt: s.createdAt, closedAt: s.closedAt, paymentMethod: s.paymentMethod, paidTotal: s.paidTotal,
      members: s.members.filter((m) => m.approved).length, totals: totals(s.items),
      unresolved: s.items.filter((i) => i.status === 'DISPUTED' || i.status === 'VOID_REQUESTED').length,
    })),
  });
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
