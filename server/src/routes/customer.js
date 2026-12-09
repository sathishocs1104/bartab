import { claimRecovery } from '../services/recoveryService.js';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { HttpError, asyncHandler } from '../errors.js';
import { blockStaffDevice, requireCustomer, requireCustomerOrCreate } from '../middleware/requireCustomer.js';
import * as sessions from '../services/sessionService.js';
import { claimRound } from '../services/roundService.js';
import * as items from '../services/itemService.js';
import { computeBill, buildBillRounds } from '../services/billService.js';
import { getBillingSettings } from '../services/billingSettings.js';
import { buildTab } from '../services/tabService.js';
import { publishSession, joinDevice, removeDevice, notifyBillRequested } from '../socket/index.js';

const router = Router();
const empty = z.object({}).strict();

// A waiter-minted round QR lands here. The session is ALWAYS derived from the device cookie afterwards.
router.post('/r/:token/scan', blockStaffDevice, requireCustomerOrCreate, asyncHandler(async (req, res) => {
  const { name } = z.object({ name: z.string().trim().min(1).max(24).optional() }).strict().parse(req.body ?? {});
  const { session, member, joined } = await claimRound(req.params.token, req.deviceId, name);
  joinDevice(req.deviceId, session.id);
  await publishSession(session.id);
  res.status(joined ? 202 : 200).json({ approved: member.approved, isOwner: member.isOwner });
}));

// Friends request access; the owner must approve on their customer screen.
router.post('/j/:token/scan', blockStaffDevice, requireCustomerOrCreate, asyncHandler(async (req, res) => {
  const { name } = z.object({ name: z.string().trim().min(1).max(24).optional() }).strict().parse(req.body ?? {});
  const { session, member } = await sessions.joinByInvite(req.params.token, req.deviceId, name);
  joinDevice(req.deviceId, session.id);
  await publishSession(session.id);
  res.json({ approved: member.approved, isOwner: member.isOwner });
}));

router.post('/recover/:token/scan', blockStaffDevice, requireCustomerOrCreate, asyncHandler(async (req, res) => {
  empty.parse(req.body ?? {});
  const result = await claimRecovery(req.params.token, req.deviceId);
  if (result.previousDeviceId !== req.deviceId) removeDevice(result.previousDeviceId, result.sessionId);
  joinDevice(req.deviceId, result.sessionId);
  await publishSession(result.sessionId);
  res.json({ approved: true, isOwner: true });
}));

router.post('/session/invite', requireCustomer, asyncHandler(async (req, res) => {
  empty.parse(req.body ?? {});
  const owner = await sessions.requireMembership(req.deviceId, { owner: true });
  res.json(await sessions.createInvite(owner));
}));

router.get('/session/current', requireCustomer, asyncHandler(async (req, res) => {
  const m = await sessions.findCustomerViewMembership(req.deviceId);
  if (!m) return res.json({ tab: null });
  res.json({ tab: await buildTab(m.sessionId, { kind: 'customer', deviceId: req.deviceId }) });
}));

router.post('/members/:id/approve', requireCustomer, asyncHandler(async (req, res) => {
  empty.parse(req.body ?? {});
  const owner = await sessions.requireMembership(req.deviceId, { owner: true });
  await sessions.approveMember(owner, req.params.id);
  await publishSession(owner.sessionId);
  res.json({ ok: true });
}));

router.post('/members/:id/deny', requireCustomer, asyncHandler(async (req, res) => {
  empty.parse(req.body ?? {});
  const owner = await sessions.requireMembership(req.deviceId, { owner: true });
  const denied = await sessions.denyMember(owner, req.params.id);
  removeDevice(denied.deviceId, owner.sessionId);
  await publishSession(owner.sessionId);
  res.json({ ok: true });
}));

router.post('/items/confirm-all', requireCustomer, asyncHandler(async (req, res) => {
  empty.parse(req.body ?? {});
  const member = await sessions.requireMembership(req.deviceId);
  const count = await items.confirmAll(member);
  if (count) await publishSession(member.sessionId);
  res.json({ confirmed: count });
}));

router.post('/items/:id/confirm', requireCustomer, asyncHandler(async (req, res) => {
  empty.parse(req.body ?? {});
  const member = await sessions.requireMembership(req.deviceId);
  await items.confirmItem(member, req.params.id);
  await publishSession(member.sessionId);
  res.json({ ok: true });
}));

router.post('/items/:id/dispute', requireCustomer, asyncHandler(async (req, res) => {
  empty.parse(req.body ?? {});
  const member = await sessions.requireMembership(req.deviceId);
  await items.disputeItem(member, req.params.id);
  await publishSession(member.sessionId);
  res.json({ ok: true });
}));

router.post('/items/:id/void-decision', requireCustomer, asyncHandler(async (req, res) => {
  const { approve } = z.object({ approve: z.boolean() }).strict().parse(req.body);
  const owner = await sessions.requireMembership(req.deviceId, { owner: true });
  await items.voidDecision(owner, req.params.id, approve);
  await publishSession(owner.sessionId);
  res.json({ ok: true });
}));

router.post('/session/request-bill', requireCustomer, asyncHandler(async (req, res) => {
  empty.parse(req.body ?? {});
  const owner = await sessions.requireMembership(req.deviceId, { owner: true });
  await sessions.requestBill({ sessionId: owner.sessionId, type: 'CUSTOMER', id: owner.id });
  await publishSession(owner.sessionId);
  await notifyBillRequested(owner.sessionId); // waiters get a chime + banner
  res.json({ ok: true });
}));

router.post('/session/report', requireCustomer, asyncHandler(async (req, res) => {
  const { note } = z.object({ note: z.string().trim().max(200).optional() }).strict().parse(req.body ?? {});
  const m = await sessions.findMembership(req.deviceId); // any member, approved or not
  if (!m) throw new HttpError(404, 'No active tab');
  await sessions.reportProblem(m, note);
  await publishSession(m.sessionId); // refreshes the manager's Sessions page
  res.json({ ok: true });
}));

router.get('/session/bill', requireCustomer, asyncHandler(async (req, res) => {
  const m = await sessions.requireMembership(req.deviceId);
  const booking = m.session.bookingId ? await prisma.booking.findUnique({ where: { id: m.session.bookingId } }) : null;
  const [orderItems, memberCount, settings] = await Promise.all([
    prisma.orderItem.findMany({ where: { sessionId: m.sessionId } }),
    prisma.member.count({ where: { sessionId: m.sessionId, approved: true } }),
    getBillingSettings(),
  ]);
  const showPrices = settings.showPricesInCustomerApp !== false;
  const { upiUri, ...bill } = computeBill(orderItems, memberCount, { partySize: booking?.partySize, sponsorPays: booking?.sponsorPays, discountPercent: m.session.discountPercent, billingSettings: m.session.billingSettings }); // customers never get a UPI link: the waiter takes payment
  const rounds = await buildBillRounds(m.sessionId, orderItems);
  if (!showPrices) {
    return res.json({
      status: m.session.status,
      showPrices: false,
      lines: bill.lines.map(({ name, qty, offer }) => ({ name, qty, offer })),
      rounds: rounds.map(({ id, n, confirmedAt, lines }) => ({
        id,
        n,
        confirmedAt,
        lines: lines.map(({ name, qty, offer }) => ({ name, qty, offer })),
      })),
    });
  }
  res.json({ status: m.session.status, showPrices: true, ...bill, rounds });
}));

export default router;
