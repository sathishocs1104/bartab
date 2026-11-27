import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { HttpError, asyncHandler } from '../errors.js';
import { blockStaffDevice, requireCustomer, requireCustomerOrCreate } from '../middleware/requireCustomer.js';
import * as sessions from '../services/sessionService.js';
import { claimRound } from '../services/roundService.js';
import * as items from '../services/itemService.js';
import { computeBill } from '../services/billService.js';
import { buildTab } from '../services/tabService.js';
import { publishSession, joinDevice } from '../socket/index.js';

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

// Friends scan the OWNER's invite QR: joined immediately (the owner showing it is the approval).
router.post('/j/:token/scan', blockStaffDevice, requireCustomerOrCreate, asyncHandler(async (req, res) => {
  const { name } = z.object({ name: z.string().trim().min(1).max(24).optional() }).strict().parse(req.body ?? {});
  const { session, member } = await sessions.joinByInvite(req.params.token, req.deviceId, name);
  joinDevice(req.deviceId, session.id);
  await publishSession(session.id);
  res.json({ approved: member.approved, isOwner: member.isOwner });
}));

router.post('/session/invite', requireCustomer, asyncHandler(async (req, res) => {
  empty.parse(req.body ?? {});
  const owner = await sessions.requireMembership(req.deviceId, { owner: true });
  res.json(await sessions.createInvite(owner));
}));

router.get('/session/current', requireCustomer, asyncHandler(async (req, res) => {
  const m = await sessions.findMembership(req.deviceId);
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

router.post('/items/confirm-all', requireCustomer, asyncHandler(async (req, res) => {
  empty.parse(req.body ?? {});
  const owner = await sessions.requireMembership(req.deviceId, { owner: true });
  const count = await items.confirmAll(owner);
  if (count) await publishSession(owner.sessionId);
  res.json({ confirmed: count });
}));

router.post('/items/:id/confirm', requireCustomer, asyncHandler(async (req, res) => {
  empty.parse(req.body ?? {});
  const owner = await sessions.requireMembership(req.deviceId, { owner: true });
  await items.confirmItem(owner, req.params.id);
  await publishSession(owner.sessionId);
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
  await sessions.requestBill(owner);
  await publishSession(owner.sessionId);
  res.json({ ok: true });
}));

// Owner closes the tab after paying (bill requested, nothing disputed).
router.post('/session/close', requireCustomer, asyncHandler(async (req, res) => {
  empty.parse(req.body ?? {});
  const owner = await sessions.requireMembership(req.deviceId, { owner: true });
  await sessions.closeSession({ type: 'CUSTOMER', id: owner.id, label: owner.name }, owner.sessionId, 'CUSTOMER_REPORTED');
  await publishSession(owner.sessionId);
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
  const [orderItems, memberCount] = await Promise.all([
    prisma.orderItem.findMany({ where: { sessionId: m.sessionId } }),
    prisma.member.count({ where: { sessionId: m.sessionId, approved: true } }),
  ]);
  res.json({ status: m.session.status, ...computeBill(orderItems, memberCount) });
}));

export default router;
