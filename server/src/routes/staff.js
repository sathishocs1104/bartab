import { currentTenant, tenantId } from '../tenantContext.js';
import { consumeGrant } from '../services/platformService.js';
import { bestOffer, offerLabel } from '../services/offerService.js';
import { createRecovery } from '../services/recoveryService.js';
import { Router } from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { platformDb, prisma } from '../db.js';
import { computeBarBillingStatus } from '../services/billingStatus.js';
import { HttpError, asyncHandler } from '../errors.js';
import { requireStaff, requireWaiter, signStaffToken } from '../middleware/requireStaff.js';
import { audit } from '../services/audit.js';
import { buildPrintableBill } from '../services/billService.js';
import { getBillingSettings } from '../services/billingSettings.js';
import { buildEscPosReceipt, isLocalPrinterIp, listPrinters, printBillToPrinters, sendToWifiPrinter } from '../services/printerService.js';
import { config } from '../config.js';
import * as items from '../services/itemService.js';
import * as rounds from '../services/roundService.js';
import * as bookings from '../services/bookingService.js';
import * as sessions from '../services/sessionService.js';
import { buildTab } from '../services/tabService.js';
import { publishSession, publishStaff } from '../socket/index.js';

import { sortMenu } from '../services/menuService.js';

const router = Router();

router.get('/staff/billing-alert', requireStaff, asyncHandler(async (_req, res) => {
  const barId = currentTenant()?.bar?.id;
  const bar = barId
    ? await platformDb.bar.findUnique({
        where: { id: barId },
        select: { id: true, paymentEnabled: true, freeUntil: true, nextDueDate: true, planNote: true },
      })
    : null;
  res.json(computeBarBillingStatus(bar));
}));

// Tiny in-memory brute-force guard for PIN login (4-digit PINs are guessable).
const attempts = new Map();
function throttle(key) {
  const now = Date.now();
  const hits = (attempts.get(key) || []).filter((t) => now - t < 60_000);
  if (hits.length >= 8) throw new HttpError(429, 'Too many attempts, wait a minute');
  hits.push(now);
  attempts.set(key, hits);
}

router.post('/staff/platform-access', asyncHandler(async (req, res) => {
  const { token } = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/) }).strict().parse(req.body);
  const { staff, ...delegation } = await consumeGrant(token, currentTenant()?.bar);
  res.set('Cache-Control', 'no-store');
  res.cookie('staffDevice', '1', { httpOnly: true, secure: config.cookieSecure, sameSite: 'lax', path: '/', maxAge: 3600000 });
  res.json({ token: signStaffToken(staff, delegation), staff: { id: staff.id, name: staff.name, role: staff.role } });
}));

router.post('/staff/login', asyncHandler(async (req, res) => {
  const { name, pin } = z.object({ name: z.string().trim().min(1).max(40), pin: z.string().min(4).max(128) }).strict().parse(req.body);
  if (process.env.NODE_ENV !== 'test') throttle(`${tenantId()}:${req.ip}:${name.toLowerCase()}`);
  const staff = await prisma.staff.findFirst({ where: { name: { equals: name, mode: 'insensitive' } } });
  // Same error for unknown name / wrong PIN.
  if (!staff?.active || !(await bcrypt.compare(pin, staff.pinHash))) throw new HttpError(401, 'Wrong username or password / PIN');
  res.cookie('staffDevice', '1', { httpOnly: true, secure: config.cookieSecure, sameSite: 'lax', maxAge: 1000 * 60 * 60 * 24 * 365, path: '/' });
  res.json({ token: signStaffToken(staff), staff: { id: staff.id, name: staff.name, role: staff.role } });
}));

// Any staff member can change their own PIN (waiter or manager). Needs the current PIN.
router.post('/staff/change-pin', requireStaff, asyncHandler(async (req, res) => {
  const secret = z.string().regex(/^\d{4}$/, 'Enter a 4-digit PIN');
  // Existing managers can still replace a previously configured password with a PIN.
  const { currentPin, newPin } = z.object({ currentPin: req.staff.role === 'MANAGER' ? z.string().min(4).max(128) : secret, newPin: secret }).strict().parse(req.body);
  if (process.env.NODE_ENV !== 'test') throttle(`pin:${req.staff.id}`);
  if (newPin === currentPin) throw new HttpError(400, 'New PIN must be different');
  if (['0000', '1111', '1234', '9999', '123456', '000000'].includes(newPin)) throw new HttpError(400, 'Choose a less obvious PIN');
  const me = await prisma.staff.findUnique({ where: { id: req.staff.id } });
  if (!me || !(await bcrypt.compare(currentPin, me.pinHash))) throw new HttpError(401, 'Current PIN is wrong');
  const pinHash = await bcrypt.hash(newPin, 10);
  await prisma.$transaction(async (tx) => {
    await tx.staff.update({ where: { id: me.id }, data: { pinHash } });
    await audit(tx, { actorType: me.role === 'MANAGER' ? 'MANAGER' : 'STAFF', actorId: me.id, action: 'STAFF_PIN_CHANGED', data: { name: me.name } });
  });
  res.json({ ok: true });
}));

router.get('/menu', requireStaff, asyncHandler(async (_req, res) => {
  const categories = await prisma.menuCategory.findMany();
  const disabled = categories.filter((c) => !c.active);
  const menu = await prisma.menuItem.findMany({ where: { active: true, category: { notIn: disabled.map((c) => c.name) } }, orderBy: [{ category: 'asc' }, { name: 'asc' }] });
  const offers = await prisma.offer.findMany({ where: { active: true } });
  const now = new Date();
  res.json({ menu: sortMenu(menu, categories).map(item => {
    const best = bestOffer(offers, item, item.price, 2, now);
    return { ...item, offer: best ? { id: best.offer.id, name: best.offer.name, kind: best.offer.kind, percent: best.offer.percent, label: offerLabel(best.offer), timing: best.offer.allDay ? 'All day' : `${best.offer.startTime}–${best.offer.endTime} IST` } : null };
  }) });
}));

router.get('/staff/tables', requireStaff, asyncHandler(async (_req, res) => {
  res.json({ tables: await bookings.listTablesForStaff() });
}));

const phone = z.string().trim().transform((v) => v.replace(/[\s-]/g, '')).pipe(z.string().regex(/^\+?\d{7,15}$/, 'Enter a valid mobile number'));
const optional = (schema) => z.preprocess((v) => (v === '' || v === null ? undefined : v), schema.optional());

// Seat a party (one or several tables). Mobile is required; name and head count are optional.
const seatList = z.array(z.number().int().min(1).max(100)).min(1).max(100);
router.post('/staff/tables/:tableId/bookings', ...requireWaiter, asyncHandler(async (req, res) => {
  const body = z.object({
    seats: seatList,
    extraTables: z.array(z.object({ tableId: z.string().min(1), seats: seatList }).strict()).max(10).optional(),
    partySize: optional(z.number().int().min(1).max(200)),
    sponsorPays: z.boolean().optional(),
    customerName: optional(z.string().trim().min(1).max(40)),
    customerPhone: phone,
  }).strict().parse(req.body);
  const booking = await bookings.createBooking(req.staff, req.params.tableId, body);
  publishStaff();
  res.status(201).json({ id: booking.id });
}));

router.post('/staff/bookings/:id/seats', ...requireWaiter, asyncHandler(async (req, res) => {
  const body = z.object({
    groups: z.array(z.object({ tableId: z.string().min(1), seats: seatList }).strict()).min(1).max(11),
    additionalGuests: z.number().int().min(1).max(200),
  }).strict().parse(req.body);
  const result = await bookings.addBookingSeats(req.staff, req.params.id, body);
  if (result.sessionId) await publishSession(result.sessionId);
  publishStaff();
  res.json({ ok: true });
}));

router.post('/staff/bookings/:id/recovery', ...requireWaiter, asyncHandler(async (req, res) => {
  const { customerPhone } = z.object({ customerPhone: phone }).strict().parse(req.body);
  res.json(await createRecovery(req.staff, req.params.id, customerPhone));
}));

router.get('/staff/bookings/:id', requireStaff, asyncHandler(async (req, res) => {
  const overview = await bookings.bookingOverview(req.params.id);
  const tab = overview.sessionId ? await buildTab(overview.sessionId, { kind: 'staff' }) : null;
  res.json({ ...overview, tab });
}));

router.post('/staff/bookings/:id/cancel', ...requireWaiter, asyncHandler(async (req, res) => {
  z.object({}).strict().parse(req.body ?? {});
  await bookings.cancelBooking(req.staff, req.params.id);
  publishStaff();
  res.json({ ok: true });
}));

// Rule 5: ONLY menuItemId + qty are read. Unknown fields (e.g. `price`) are stripped, never used.
const addSchema = z.object({ menuItemId: z.string().min(1), qty: z.number().int().min(1).max(50) });
router.post('/staff/bookings/:id/items', ...requireWaiter, asyncHandler(async (req, res) => {
  const body = addSchema.parse(req.body);
  const item = await rounds.addToRound(req.staff, req.params.id, body);
  publishStaff();
  res.status(201).json({ id: item.id });
}));

router.post('/staff/bookings/:id/draft-quantity', ...requireWaiter, asyncHandler(async (req, res) => {
  const body = z.object({ menuItemId: z.string().min(1), delta: z.union([z.literal(1), z.literal(-1)]), draftRoundId: z.string().min(1).nullable() }).strict().parse(req.body);
  const result = await rounds.adjustDraft(req.staff, req.params.id, body);
  publishStaff();
  res.json(result);
}));

router.post('/staff/bookings/:id/items/batch', ...requireWaiter, asyncHandler(async (req, res) => {
  const { items: entries } = z.object({ items: z.array(addSchema.strict()).min(1).max(30) }).strict().parse(req.body);
  const added = await rounds.addItemsToRound(req.staff, req.params.id, entries);
  publishStaff();
  res.status(201).json({ ids: added.map((item) => item.id) });
}));

router.post('/staff/bookings/:id/send', ...requireWaiter, asyncHandler(async (req, res) => {
  const { pricingQuote } = z.object({ pricingQuote: z.string().length(64).optional() }).strict().parse(req.body ?? {});
  const r = await rounds.sendRound(req.staff, req.params.id, pricingQuote);
  if (r.sessionId) await publishSession(r.sessionId); // refresh scan/verification requirements
  else publishStaff();
  res.json({ released: r.released, roundId: r.round.id, token: r.token });
}));

// The customer asked the waiter for the bill: same action as the customer's "Request bill". Customer phones jump to the bill.
router.post('/staff/sessions/:id/request-bill', requireStaff, asyncHandler(async (req, res) => {
  z.object({}).strict().parse(req.body ?? {});
  await sessions.requestBill({ sessionId: req.params.id, type: req.staff.role === 'MANAGER' ? 'MANAGER' : 'STAFF', id: req.staff.id });
  await publishSession(req.params.id);
  res.json({ ok: true });
}));

// Waiter closes the tab after payment (bill must be requested, nothing disputed).
// Receipt data for printing (waiter and manager).
router.patch('/staff/sessions/:id/discount', ...requireWaiter, asyncHandler(async (req,res) => {
  const { percent } = z.object({ percent: z.number().min(0).max(100).multipleOf(0.01).refine(value => value === 0 || value >= 1, 'Discount must be 1–100%, or 0 to remove it') }).strict().parse(req.body);
  await prisma.$transaction(async tx => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${req.params.id}))`;
    const s = await tx.session.findUnique({ where: { id: req.params.id } });
    if (!s || s.status !== 'BILLING') throw new HttpError(409, 'Generate the bill first. Closed bills cannot be changed.');
    await tx.session.update({ where: { id: s.id }, data: { discountPercent: percent } });
    await audit(tx, { sessionId: s.id, actorType: 'STAFF', actorId: req.staff.id, action: 'BILL_DISCOUNT_CHANGED', data: { from: s.discountPercent, to: percent } });
  });
  await publishSession(req.params.id);
  res.json(await buildPrintableBill(req.params.id));
}));
router.get('/staff/sessions/:id/bill', requireStaff, asyncHandler(async (req, res) => {
  res.json(await buildPrintableBill(req.params.id));
}));
router.post('/staff/sessions/:id/print', requireStaff, asyncHandler(async (req, res) => {
  const body = z.object({
    printerIds: z.array(z.string().min(1)).min(1).optional(),
    printerId: z.string().min(1).optional(),
    width: z.union([z.literal(58), z.literal(80)]).optional(),
  }).strict().parse(req.body ?? {});

  const requestedIds = body.printerIds ?? (body.printerId ? [body.printerId] : null);
  const bill = await buildPrintableBill(req.params.id);

  if (requestedIds) {
    const uniqueIds = [...new Set(requestedIds)];
    const printers = await prisma.printer.findMany({
      where: { id: { in: uniqueIds }, isActive: true },
      orderBy: { createdAt: 'asc' },
    });
    if (printers.length !== uniqueIds.length) {
      throw new HttpError(400, 'One or more selected printers are inactive or do not exist.');
    }
    for (const p of printers) {
      if (!isLocalPrinterIp(p.ipAddress)) {
        throw new HttpError(400, `Printer "${p.name}" has an invalid local network address.`);
      }
    }
    const results = await printBillToPrinters({ bill, printers });
    return res.json({
      success: true,
      ok: results.some((r) => r.ok),
      results,
    });
  }

  const [settings, activePrinters] = await Promise.all([
    getBillingSettings(),
    listPrinters(prisma, { activeOnly: true }),
  ]);
  const primary = activePrinters[0];
  const ip = primary?.ipAddress || settings.printerIp;
  const port = primary?.port || settings.printerPort || 9100;
  const width = body.width ?? primary?.paperWidth ?? settings.printerWidth ?? 80;
  await sendToWifiPrinter({ ip, port, payload: buildEscPosReceipt(bill, width) });
  res.json({ ok: true, success: true });
}));

router.post('/staff/sessions/:id/close', ...requireWaiter, asyncHandler(async (req, res) => {
  const { method, expectedTotal } = z.object({ method: z.enum(['CASH', 'UPI', 'CARD']), expectedTotal: z.number().int().min(0).optional() }).strict().parse(req.body ?? {});
  await sessions.closeSession({ type: 'STAFF', id: req.staff.id, label: req.staff.name }, req.params.id, method, expectedTotal);
  await publishSession(req.params.id);
  res.json({ ok: true });
}));

// Customer left without paying: waiter closes the tab, reason required, logged and flagged for the manager.
router.post('/staff/sessions/:id/escaped', ...requireWaiter, asyncHandler(async (req, res) => {
  const { reason } = z.object({ reason: z.string().trim().min(3).max(200) }).strict().parse(req.body);
  await sessions.closeAsEscaped({ type: 'STAFF', id: req.staff.id, label: req.staff.name }, req.params.id, reason);
  await publishSession(req.params.id);
  res.json({ ok: true });
}));

router.post('/staff/rounds/ack', ...requireWaiter, asyncHandler(async (req, res) => {
  const { code, roundId } = z.object({ code: z.string().regex(/^\d{6}$/), roundId: z.string().min(1).optional() }).strict().parse(req.body);
  const round = await rounds.acknowledgeRound(req.staff, code, roundId);
  await publishSession(round.sessionId);
  res.json({ ok: true, table: round.table.name });
}));

router.post('/staff/items/:id/request-void', ...requireWaiter, asyncHandler(async (req, res) => {
  const { reason } = z.object({ reason: z.string().trim().min(1).max(200) }).strict().parse(req.body);
  const sessionId = await items.requestVoid(req.staff, req.params.id, reason);
  await publishSession(sessionId);
  res.json({ ok: true });
}));

router.post('/staff/items/:id/note', ...requireWaiter, asyncHandler(async (req, res) => {
  const { note } = z.object({ note: z.string().trim().min(1).max(300) }).strict().parse(req.body);
  const sessionId = await items.addNote(req.staff, req.params.id, note);
  await publishSession(sessionId);
  res.json({ ok: true });
}));

export default router;
