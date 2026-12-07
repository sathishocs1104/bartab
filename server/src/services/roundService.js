import crypto from 'node:crypto';
import { prisma } from '../db.js';
import { HttpError } from '../errors.js';
import { audit } from './audit.js';
import { quoteDraft, freezeDraft } from './offerService.js';

import { lockMenu, menuLabel } from './menuService.js';

const ACTIVE = ['OPEN', 'BILLING'];
const TOKEN_TTL_MS = 3 * 60 * 60 * 1000;

const lockKey = (tx, key) => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))`;
const bookingSession = (tx, bookingId) => tx.session.findUnique({ where: { bookingId } });

async function loadBooking(tx, bookingId) {
  const b = await tx.booking.findUnique({ where: { id: bookingId }, include: { table: true } });
  if (!b) throw new HttpError(404, 'Booking not found');
  if (b.status !== 'ACTIVE') throw new HttpError(409, 'This booking is closed');
  return b;
}

// ---- Waiter side -----------------------------------------------------------------------------

// Rule 5/6: only menuItemId+qty are accepted; name & price are snapshotted from the menu now.
// Items sit in a DRAFT round (invisible to customers, not billable) until the customer claims it.
export async function addToRound(staff, bookingId, item) {
  return (await addItemsToRound(staff, bookingId, [item]))[0];
}

// All selected servings commit together; a stock change cannot leave half an order added.
export function addItemsToRound(staff, bookingId, entries) {
  return prisma.$transaction(async (tx) => {
    await lockKey(tx, bookingId);
    const booking = await loadBooking(tx, bookingId);
    const session = await bookingSession(tx, bookingId);
    if (session && session.status !== 'OPEN') throw new HttpError(409, 'Cannot add items to this session');
    await lockMenu(tx);
    let round = await tx.round.findFirst({ where: { bookingId, status: 'DRAFT' } });
    if (!round) round = await tx.round.create({ data: { tableId: booking.tableId, bookingId, createdByStaffId: staff.id } });
    const added = [];
    for (const { menuItemId, qty } of entries) {
      const menu = await tx.menuItem.findUnique({ where: { id: menuItemId } });
      if (!menu || !menu.active) throw new HttpError(404, 'Menu item not available');
      const category = await tx.menuCategory.findUnique({ where: { name: menu.category } });
      if (category && !category.active) throw new HttpError(409, 'This category is unavailable');
      const item = await tx.orderItem.create({ data: { roundId: round.id, menuItemId, nameSnapshot: menuLabel(menu), priceSnapshot: menu.price, typeSnapshot: menu.type, qty, addedByStaffId: staff.id } });
      await audit(tx, { sessionId: session?.id ?? null, actorType: 'STAFF', actorId: staff.id, action: 'ITEM_ADDED', data: { itemId: item.id, roundId: round.id, table: booking.table.name, seats: booking.seats, name: menuLabel(menu), price: menu.price, qty } });
      added.push(item);
    }
    return added;
  });
}

// Direct +/- edits apply only to unsent draft items, serialized with sending.
export function adjustDraft(staff, bookingId, { menuItemId, delta, draftRoundId }) {
  return prisma.$transaction(async (tx) => {
    await lockKey(tx, bookingId);
    const booking = await loadBooking(tx, bookingId);
    const session = await bookingSession(tx, bookingId);
    if (session && session.status !== 'OPEN') throw new HttpError(409, 'Cannot change this order');
    let round = await tx.round.findFirst({ where: { bookingId, status: 'DRAFT' } });
    if (draftRoundId && round?.id !== draftRoundId) throw new HttpError(409, 'Order was sent or changed. Refresh and try again.');
    const existing = round ? await tx.orderItem.findMany({ where: { roundId: round.id, menuItemId, status: 'PENDING' }, orderBy: { createdAt: 'desc' } }) : [];
    const quantity = existing.reduce((n, item) => n + item.qty, 0);
    if (delta < 0 && !quantity) throw new HttpError(409, 'No unsent quantity to remove');
    if (delta > 0 && quantity >= 50) throw new HttpError(400, 'Maximum 50 servings per draft');
    let changed;
    if (delta > 0) {
      await lockMenu(tx);
      const menu = await tx.menuItem.findUnique({ where: { id: menuItemId } });
      if (!menu?.active) throw new HttpError(409, 'This serving is out of stock');
      const category = await tx.menuCategory.findUnique({ where: { name: menu.category } });
      if (category && !category.active) throw new HttpError(409, 'This category is unavailable');
      if (!round) round = await tx.round.create({ data: { tableId: booking.tableId, bookingId, createdByStaffId: staff.id } });
      const same = existing.find((item) => item.priceSnapshot === menu.price && item.typeSnapshot === menu.type && item.nameSnapshot === menuLabel(menu) && item.addedByStaffId === staff.id);
      changed = same ? await tx.orderItem.update({ where: { id: same.id }, data: { qty: same.qty + 1 } })
        : await tx.orderItem.create({ data: { roundId: round.id, menuItemId, nameSnapshot: menuLabel(menu), priceSnapshot: menu.price, typeSnapshot: menu.type, qty: 1, addedByStaffId: staff.id } });
    } else {
      const item = existing[0];
      changed = await tx.orderItem.update({ where: { id: item.id }, data: item.qty === 1 ? { status: 'VOIDED' } : { qty: item.qty - 1 } });
    }
    await audit(tx, { sessionId: session?.id ?? null, actorType: 'STAFF', actorId: staff.id, action: 'DRAFT_QUANTITY_CHANGED', data: { itemId: changed.id, roundId: round.id, menuItemId, delta, before: quantity, after: quantity + delta } });
    return { quantity: quantity + delta };
  });
}

async function newAckCode(tx) {
  // 6 digits; unique among unacknowledged rounds so the waiter's scan is unambiguous.
  for (let i = 0; i < 20; i++) {
    const c = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
    if (!(await tx.round.findFirst({ where: { ackCode: c, ackedAt: null } }))) return c;
  }
  throw new HttpError(500, 'Could not allocate a code, try again');
}

/**
 * "Send to customer".
 *  - an open tab receives later batches directly, pending customer confirmation and waiter verification.
 *  - no tab yet        -> freezes the draft and mints the one-time QR; only the customer's scan can start the session (rule 1).
 */
export function sendRound(staff, bookingId, pricingQuote) {
  return prisma.$transaction(async (tx) => {
    await lockKey(tx, bookingId);
    await loadBooking(tx, bookingId);
    const round = await tx.round.findFirst({ where: { bookingId, status: 'DRAFT' }, include: { items: true } });
    if (!round || !round.items.some((item) => item.status === 'PENDING')) throw new HttpError(409, 'Nothing to send');
    const session = await bookingSession(tx, bookingId);
    if (session?.status === 'BILLING') throw new HttpError(409, 'Cannot add items to a BILLING session');

    await lockMenu(tx);
    const now = new Date();
    const pricing = await quoteDraft(round.items, tx, now);
    if ((pricingQuote && pricingQuote !== pricing.quote) || (pricing.hasOffers && !pricingQuote)) {
      throw new HttpError(409, 'Offer or order changed. Review the refreshed total and send again.');
    }
    await freezeDraft(tx, pricing, staff, round.id, now);

    // Non-offer batches retain the existing append behavior. Offers get a separate,
    // immutable sent batch so later items never change previously quoted BOGO pairs.
    // Keep additions in the current round until the customer finishes reviewing it.
    const pending = await tx.round.findFirst({
      where: { bookingId, ackedAt: null, OR: [
        { status: 'SENT' },
        { status: 'CLAIMED', items: { some: { status: 'PENDING' } } },
      ] },
      orderBy: { createdAt: 'desc' },
    });
    const pendingHasOffers = pending && (await tx.orderItem.findMany({ where: { roundId: pending.id } })).some(item => item.offerSnapshot);
    if (pending && !pricing.hasOffers && !pendingHasOffers) {
      await tx.orderItem.updateMany({ where: { roundId: round.id, status: 'PENDING' }, data: { sessionId: pending.sessionId } });
      await tx.orderItem.updateMany({ where: { roundId: round.id }, data: { roundId: pending.id } });
      // Only the now-empty staging container is removed; every order item is preserved.
      await tx.round.delete({ where: { id: round.id } });
      const merged = await tx.round.update({ where: { id: pending.id }, data: { sentAt: new Date() } });
      await audit(tx, { sessionId: pending.sessionId, actorType: 'STAFF', actorId: staff.id, action: 'ROUND_ITEMS_APPENDED', data: { roundId: pending.id, draftRoundId: round.id, itemIds: round.items.map((i) => i.id) } });
      return { round: merged, released: pending.status === 'CLAIMED', token: pending.status === 'SENT' ? pending.token : undefined, sessionId: pending.sessionId };
    }

    if (session?.status === 'OPEN') {
      await tx.orderItem.updateMany({ where: { roundId: round.id, status: 'PENDING' }, data: { sessionId: session.id } });
      const released = await tx.round.update({ where: { id: round.id }, data: {
        status: 'CLAIMED', sessionId: session.id, sentAt: new Date(), claimedAt: new Date(), ackCode: await newAckCode(tx),
      } });
      await audit(tx, { sessionId: session.id, actorType: 'STAFF', actorId: staff.id, action: 'ROUND_SENT', data: { roundId: round.id, items: round.items.length, direct: true } });
      return { round: released, released: true, sessionId: session.id };
    }

    const token = crypto.randomBytes(18).toString('base64url');
    const sent = await tx.round.update({ where: { id: round.id }, data: { status: 'SENT', token, sentAt: new Date() } });
    await audit(tx, { sessionId: session?.id ?? null, actorType: 'STAFF', actorId: staff.id, action: 'ROUND_SENT', data: { roundId: round.id, items: round.items.length } });
    return { round: sent, released: false, token, sessionId: session?.id };
  });
}

async function verify(tx, round, staff, manual, reason) {
  if (round.status !== 'CLAIMED' || round.ackedAt) throw new HttpError(409, 'This round is already verified or not with the customer yet');
  if (round.items.some((i) => i.status === 'PENDING')) throw new HttpError(409, 'Customer has not confirmed every item yet');
  const updated = await tx.round.updateMany({ where: { id: round.id, status: 'CLAIMED', ackedAt: null }, data: { ackedAt: new Date(), ackedByStaffId: staff.id } });
  if (!updated.count) throw new HttpError(409, 'This round is already verified');
  await audit(tx, { sessionId: round.sessionId, actorType: 'STAFF', actorId: staff.id, action: 'ROUND_ACKNOWLEDGED', data: { roundId: round.id, table: round.table.name, ...(manual && { manual: true, reason }) } });
}

// Waiter scans the customer's "confirmed" code. Only valid once nothing is left PENDING.
export function acknowledgeRound(staff, code, roundId) {
  return prisma.$transaction(async (tx) => {
    const round = await tx.round.findFirst({
      where: { ackCode: code, status: 'CLAIMED', ackedAt: null, session: { status: { in: ACTIVE } } },
      include: { items: true, table: true },
    });
    if (!round) throw new HttpError(404, 'Code not found or already used');
    // Started from a batch's own Verify button: the scanned code must belong to THAT batch.
    if (roundId && round.id !== roundId) throw new HttpError(409, 'This code belongs to a different round');
    await lockKey(tx, round.bookingId);
    const current = await tx.round.findUnique({ where: { id: round.id }, include: { items: true, table: true } });
    await verify(tx, current, staff, false);
    return round;
  });
}

// Manager override, for a customer whose phone is gone (no code can ever be shown). Reason is mandatory and logged as
// manual. A waiter can NOT verify without scanning the customer's code. It never touches the bill.
export function verifyRoundByManager(manager, roundId, reason) {
  return prisma.$transaction(async (tx) => {
    const round = await tx.round.findUnique({ where: { id: roundId }, include: { items: true, table: true, session: true } });
    if (!round || !round.session || !ACTIVE.includes(round.session.status)) throw new HttpError(404, 'Round not found');
    await lockKey(tx, round.bookingId);
    const current = await tx.round.findUnique({ where: { id: round.id }, include: { items: true, table: true } });
    await verify(tx, current, manager, true, reason);
    return round;
  });
}

// ---- Customer side ---------------------------------------------------------------------------

async function release(tx, round, session, member) {
  if (session.status !== 'OPEN') throw new HttpError(409, `Cannot add items to a ${session.status} session`);
  const ackCode = await newAckCode(tx);
  await tx.orderItem.updateMany({ where: { roundId: round.id, status: 'PENDING' }, data: { sessionId: session.id } });
  await tx.round.update({ where: { id: round.id }, data: { status: 'CLAIMED', sessionId: session.id, claimedAt: new Date(), ackCode } });
  await audit(tx, { sessionId: session.id, actorType: 'CUSTOMER', actorId: member.id, action: 'ROUND_CLAIMED', data: { roundId: round.id } });
}

async function requestJoin(tx, session, deviceId, name) {
  const count = await tx.member.count({ where: { sessionId: session.id } });
  const member = await tx.member.create({ data: { sessionId: session.id, deviceId, name: name || `Guest ${count}`, isOwner: false, approved: false } });
  await audit(tx, { sessionId: session.id, actorType: 'CUSTOMER', actorId: member.id, action: 'MEMBER_JOIN_REQUESTED', data: { name: member.name } });
  return member;
}

/**
 * A customer scans a waiter-minted round QR (it belongs to one booking = one party on specific seats).
 *  - booking has no session yet -> this device starts it and becomes OWNER (rules 1-2), round is released
 *  - owner scans SENT           -> round released to the tab
 *  - anyone else                -> pending join request, needs owner approval (rule 3)
 * Staff cannot hit this route (requireCustomer rejects staff JWTs), so staff can't start sessions.
 */
export function claimRound(token, deviceId, name) {
  return prisma.$transaction(async (tx) => {
    const round = await tx.round.findUnique({ where: { token } });
    if (!round) throw new HttpError(404, 'This QR is not valid');
    await lockKey(tx, round.bookingId);
    const fresh = await tx.round.findUnique({ where: { id: round.id } });
    const booking = await tx.booking.findUnique({ where: { id: round.bookingId } });
    if (booking.status !== 'ACTIVE') throw new HttpError(410, 'This QR is no longer active');
    let session = await bookingSession(tx, booking.id);
    if (session && !ACTIVE.includes(session.status)) throw new HttpError(410, 'This QR is no longer active');

    if (fresh.status === 'SENT' && Date.now() - fresh.sentAt.getTime() > TOKEN_TTL_MS) throw new HttpError(410, 'This QR has expired, ask your waiter for a new one');
    if (fresh.status === 'CLAIMED' && !session) throw new HttpError(410, 'This QR is no longer active');

    if (!session) {
      session = await tx.session.create({ data: { tableId: booking.tableId, bookingId: booking.id, ownerDeviceId: deviceId } });
      const member = await tx.member.create({ data: { sessionId: session.id, deviceId, name: name || booking.customerName || 'Owner', isOwner: true, approved: true } });
      await audit(tx, { sessionId: session.id, actorType: 'CUSTOMER', actorId: member.id, action: 'SESSION_STARTED', data: { via: 'ROUND_QR', roundId: fresh.id, seats: booking.seats } });
      await release(tx, fresh, session, member);
      return { session, member, joined: false };
    }

    const existing = await tx.member.findUnique({ where: { sessionId_deviceId: { sessionId: session.id, deviceId } } });
    if (!existing) return { session, member: await requestJoin(tx, session, deviceId, name), joined: true };
    if (existing.isOwner && fresh.status === 'SENT') await release(tx, fresh, session, existing);
    return { session, member: existing, joined: false };
  });
}
