import { buildPrintableBill } from '../src/services/billService.js';
import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import { execFileSync } from 'node:child_process';
import { buildDashboard, dashboardRange } from '../src/services/dashboardService.js';
import { FOOD_MENU, FOOD_CATEGORIES } from '../prisma/foodData.js';
import { MENU, CATEGORIES } from '../prisma/menuData.js';
import bcrypt from 'bcryptjs';
import fs from 'node:fs';
import path from 'node:path';
import { createApp } from '../src/app.js';
import { prisma } from '../src/db.js';

const app = createApp();
let table, booking, menu, waiterToken, managerToken;

async function reset() {
  await prisma.billingSettings.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.orderItem.deleteMany();
  await prisma.round.deleteMany();
  await prisma.member.deleteMany();
  await prisma.session.deleteMany();
  await prisma.booking.deleteMany();
  await prisma.table.deleteMany();
  await prisma.menuItem.deleteMany();
  await prisma.menuCategory.deleteMany();
  await prisma.staff.deleteMany();
  table = await prisma.table.create({ data: { name: 'T1', seats: 6 } });
  menu = await prisma.menuItem.create({ data: { name: 'Beer', price: 25000, category: 'Beer' } });
  const pinHash = await bcrypt.hash('1234', 4);
  await prisma.staff.create({ data: { name: 'Ravi', role: 'WAITER', pinHash } });
  await prisma.staff.create({ data: { name: 'Boss', role: 'MANAGER', pinHash } });
  waiterToken = (await request(app).post('/api/staff/login').send({ name: 'Ravi', pin: '1234' })).body.token;
  managerToken = (await request(app).post('/api/staff/login').send({ name: 'Boss', pin: '1234' })).body.token;
  booking = (await seat(table.id, [1, 2])).body.id; // default party on seats 1,2
}

// A "device" = supertest agent keeping its own cookie jar.
const device = () => request.agent(app);
const auth = (t) => ({ Authorization: `Bearer ${t}` });
const logCount = () => prisma.auditLog.count();

const seat = (tableId, seats, extra = {}, tok = waiterToken) => request(app).post(`/api/staff/tables/${tableId}/bookings`).set(auth(tok)).send({ seats, customerPhone: '9876543210', ...extra });
const post = (tok, url, body = {}) => request(app).post(url).set(auth(tok)).send(body);
const addDraft = (body = { menuItemId: menu.id, qty: 1 }, tok = waiterToken, b = booking) => post(tok, `/api/staff/bookings/${b}/items`, body);
const sendRound = (b = booking) => post(waiterToken, `/api/staff/bookings/${b}/send`);

// Waiter takes n items -> sends -> `agent` scans the QR. Returns the item ids that reached the tab.
async function order(agent, n = 1) {
  const ids = [];
  for (let i = 0; i < n; i++) ids.push((await addDraft().expect(201)).body.id);
  const sent = (await sendRound().expect(200)).body;
  if (sent.released) return { ids, token: null, status: 200 };
  const res = await agent.post(`/api/r/${sent.token}/scan`).send({});
  return { ids, token: sent.token, status: res.status };
}
async function openTab() {
  const owner = device();
  const { ids, token, status } = await order(owner);
  expect(status).toBe(200);
  const session = await prisma.session.findFirst({ where: { status: { in: ['OPEN', 'BILLING'] } } });
  return { owner, session, item: { id: ids[0] }, token };
}
// Another released item inside an existing tab (owner re-scans a fresh round QR).
const moreItems = async (owner, n = 1) => (await order(owner, n)).ids;

// Complete the explicit customer confirmation + waiter verification flow for billing fixtures.
async function verifyAll(owner) {
  await owner.post('/api/items/confirm-all').send({}).expect(200);
  const tab = (await owner.get('/api/session/current')).body.tab;
  for (const r of tab.rounds.filter((r) => !r.ackedAt)) {
    await post(waiterToken, '/api/staff/rounds/ack', { code: r.ackCode, roundId: r.id }).expect(200);
  }
}

beforeEach(reset);
afterAll(() => prisma.$disconnect());

describe('role separation', () => {
  it('staff JWT calling customer confirm -> 403', async () => {
    const { item } = await openTab();
    await post(waiterToken, `/api/items/${item.id}/confirm`).expect(403);
    await post(managerToken, `/api/items/${item.id}/confirm`).expect(403);
  });

  it('customer cookie calling staff add item -> 403', async () => {
    const { owner } = await openTab();
    await owner.post(`/api/staff/bookings/${booking}/items`).send({ menuItemId: menu.id, qty: 1 }).expect(403);
    await owner.post(`/api/staff/bookings/${booking}/send`).send({}).expect(403);
    await owner.post(`/api/staff/tables/${table.id}/bookings`).send({ seats: [3] }).expect(403);
  });

  it('manager cannot add items; waiter cannot resolve disputes', async () => {
    await addDraft({ menuItemId: menu.id, qty: 1 }, managerToken).expect(403);
    await post(waiterToken, '/api/admin/items/x/resolve', { toStatus: 'VOIDED', reason: 'x' }).expect(403);
  });

  it('staff cannot start a session by scanning a round QR', async () => {
    await addDraft().expect(201);
    const { token } = (await sendRound()).body;
    await post(waiterToken, `/api/r/${token}/scan`).expect(403);
    expect(await prisma.session.count()).toBe(0);
  });
});

describe('order rounds', () => {
  it('draft and sent items are invisible and unbillable until the customer scans', async () => {
    await addDraft().expect(201);
    expect(await prisma.session.count()).toBe(0); // staff never create sessions
    const { token } = (await sendRound()).body;
    expect(await prisma.session.count()).toBe(0);
    const owner = device();
    await owner.get('/api/session/current').expect(401); // no cookie / no tab yet
    await owner.post(`/api/r/${token}/scan`).send({}).expect(200);
    const tab = (await owner.get('/api/session/current')).body.tab;
    expect(tab.items).toHaveLength(1);
    expect(tab.items[0].status).toBe('PENDING');
    expect(tab.rounds).toHaveLength(1);
    expect(tab.rounds[0].ackCode).toMatch(/^\d{6}$/);
  });

  it('pending additions appear in the same round; waiting guests cannot access them', async () => {
    const { owner, token } = await openTab();
    const guest = device();
    await guest.post(`/api/r/${token}/scan`).send({}).expect(202); // pending member
    await addDraft().expect(201);
    const sent = (await sendRound().expect(200)).body;
    expect(sent.released).toBe(true);
    expect(sent.token).toBeUndefined();
    const tab = (await owner.get('/api/session/current')).body.tab;
    expect(tab.items).toHaveLength(2);
    expect(tab.items.every((i) => i.status === 'PENDING')).toBe(true); // owner must still confirm
    expect(tab.rounds).toHaveLength(1);
    expect((await guest.get('/api/session/current')).body.tab.items).toBeUndefined();
  });

  it('later rounds need only waiter verification after customer confirmation; all billing paths enforce it', async () => {
    const { owner, session } = await openTab();
    await owner.post('/api/session/request-bill').send({}).expect(409);
    await verifyAll(owner);
    for (let n = 2; n <= 3; n++) {
      const added = (await addDraft().expect(201)).body;
      const sent = (await sendRound().expect(200)).body;
      expect(sent.released).toBe(true);
      expect(sent.token).toBeUndefined();
      expect((await owner.get('/api/session/current')).body.tab.session.awaitingScanCount).toBe(0);
      await owner.post('/api/session/request-bill').send({}).expect(409);
      await post(waiterToken, `/api/staff/sessions/${session.id}/request-bill`).expect(409);
      const tab = (await owner.get('/api/session/current')).body.tab;
      const round = tab.rounds.find((r) => r.id === sent.roundId);
      expect(round.ackedAt).toBeNull();
      const overview = (await request(app).get(`/api/staff/bookings/${booking}`).set(auth(waiterToken)).expect(200)).body;
      expect(overview.sent).toHaveLength(0);
      expect(overview.joinToken).toBeTruthy();
      await post(waiterToken, '/api/staff/rounds/ack', { code: round.ackCode, roundId: round.id }).expect(409);
      await owner.post(`/api/items/${added.id}/confirm`).send({}).expect(200);
      await owner.post('/api/session/request-bill').send({}).expect(409);
      await post(managerToken, `/api/staff/sessions/${session.id}/request-bill`).expect(409);
      await post(waiterToken, '/api/staff/rounds/ack', { code: round.ackCode, roundId: tab.rounds[0].id }).expect(409);
      await post(waiterToken, '/api/staff/rounds/ack', { code: round.ackCode, roundId: round.id }).expect(200);
      await post(waiterToken, '/api/staff/rounds/ack', { code: round.ackCode, roundId: round.id }).expect(404);
    }
    await owner.post('/api/session/request-bill').send({}).expect(200);
    // Existing BILLING sessions from before this rule cannot bypass verification at payment.
    const last = await prisma.round.findFirst({ where: { sessionId: session.id }, orderBy: { claimedAt: 'desc' } });
    await prisma.round.update({ where: { id: last.id }, data: { ackedAt: null } });
    await post(waiterToken, `/api/staff/sessions/${session.id}/close`, { method: 'CASH' }).expect(409);
    await post(managerToken, `/api/admin/sessions/${session.id}/close`, { method: 'CASH' }).expect(409);
    await post(waiterToken, '/api/staff/rounds/ack', { code: last.ackCode, roundId: last.id }).expect(200);
    await post(waiterToken, `/api/staff/sessions/${session.id}/close`, { method: 'CASH' }).expect(200);
  });

  it('batch sent while the tab is BILLING is refused', async () => {
    const { owner } = await openTab();
    await addDraft().expect(201);
    await verifyAll(owner);
    await owner.post('/api/session/request-bill').send({}).expect(200);
    await sendRound().expect(409);
  });

  it('round QR is single-session: dead after the tab closes', async () => {
    const { owner, session, token } = await openTab();
    await post(managerToken, `/api/admin/sessions/${session.id}/reset`, { reason: 'done' }).expect(200);
    await device().post(`/api/r/${token}/scan`).send({}).expect(410);
    await owner.post(`/api/r/bogus/scan`).send({}).expect(404);
  });

  it('owner shows ack code; waiter verifies only after every item is confirmed', async () => {
    const { owner, item } = await openTab();
    const code = (await owner.get('/api/session/current')).body.tab.rounds[0].ackCode;
    await post(waiterToken, '/api/staff/rounds/ack', { code }).expect(409); // still PENDING
    await owner.post(`/api/items/${item.id}/confirm`).send({}).expect(200);
    const staffView = (await request(app).get(`/api/staff/bookings/${booking}`).set(auth(waiterToken))).body.tab;
    expect(JSON.stringify(staffView)).not.toContain(code); // waiter can't read the code
    await post(waiterToken, '/api/staff/rounds/ack', { code }).expect(200);
    await post(waiterToken, '/api/staff/rounds/ack', { code }).expect(404); // single use
    await post(managerToken, '/api/staff/rounds/ack', { code: '123456' }).expect(403);
  });

  it('waiter note on a draft item reaches the customer', async () => {
    const id = (await addDraft().expect(201)).body.id;
    await post(waiterToken, `/api/staff/items/${id}/note`, { note: 'no ice' }).expect(200);
    const owner = device();
    await owner.post(`/api/r/${(await sendRound()).body.token}/scan`).send({}).expect(200);
    expect((await owner.get('/api/session/current')).body.tab.items[0].waiterNote).toBe('no ice');
  });
});

describe('items', () => {
  it('add item with `price` field -> price ignored, snapshot from menu used', async () => {
    const res = await addDraft({ menuItemId: menu.id, qty: 2, price: 1, nameSnapshot: 'Free' }).expect(201);
    const row = await prisma.orderItem.findUnique({ where: { id: res.body.id } });
    expect(row.priceSnapshot).toBe(25000);
    expect(row.nameSnapshot).toBe('Beer');
  });

  it('price snapshot survives later menu price change', async () => {
    const res = await addDraft().expect(201);
    await prisma.menuItem.update({ where: { id: menu.id }, data: { price: 99999 } });
    expect((await prisma.orderItem.findUnique({ where: { id: res.body.id } })).priceSnapshot).toBe(25000);
  });

  it('no route exists that deletes OrderItem', () => {
    const methods = new Set();
    const walk = (stack) => stack.forEach((l) => {
      if (l.route) Object.keys(l.route.methods).forEach((m) => methods.add(m));
      if (l.handle?.stack) walk(l.handle.stack);
    });
    walk(app._router.stack);
    expect(methods.has('delete')).toBe(false);
    const src = (dir) => fs.readdirSync(dir, { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
    expect(src('src')).not.toMatch(/orderItem\.(delete|deleteMany)\(/);
  });

  it('illegal status transition -> 409', async () => {
    const { owner, item } = await openTab();
    await owner.post(`/api/items/${item.id}/confirm`).send({}).expect(200);
    await owner.post(`/api/items/${item.id}/confirm`).send({}).expect(409);
    await owner.post(`/api/items/${item.id}/dispute`).send({}).expect(409);
    await owner.post(`/api/items/${item.id}/void-decision`).send({ approve: true }).expect(409);
  });

  it('adding item to BILLING session -> 409', async () => {
    const { owner } = await openTab();
    await verifyAll(owner);
    await owner.post('/api/session/request-bill').send({}).expect(200);
    await addDraft().expect(409);
  });

  it('void request on an item the customer has not received -> 409', async () => {
    const id = (await addDraft().expect(201)).body.id;
    await post(waiterToken, `/api/staff/items/${id}/request-void`, { reason: 'x' }).expect(409);
  });

  it('repeats a finished round serving into a new draft with selected quantity and current price', async () => {
    const { owner, item } = await openTab();
    await owner.post(`/api/items/${item.id}/confirm`).send({}).expect(200);
    await verifyAll(owner);
    const previous = await prisma.orderItem.findUnique({ where: { id: item.id } });
    const tab = (await owner.get('/api/session/current').expect(200)).body.tab;
    expect(tab.items.find((entry) => entry.id === item.id).menuItemId).toBe(menu.id);
    await prisma.menuItem.update({ where: { id: menu.id }, data: { price: 30000 } });
    const repeated = (await addDraft({ menuItemId: menu.id, qty: 2 }).expect(201)).body;
    const added = await prisma.orderItem.findUnique({ where: { id: repeated.id } });
    expect(added.roundId).not.toBe(previous.roundId);
    expect(added.qty).toBe(2);
    expect(added.priceSnapshot).toBe(30000);
    expect(added.status).toBe('PENDING');
    expect(added.sessionId).toBeNull();
    expect((await prisma.round.findUnique({ where: { id: added.roundId } })).status).toBe('DRAFT');
    expect(await prisma.orderItem.findUnique({ where: { id: item.id } })).toEqual(previous);
    expect((await owner.get('/api/session/bill').expect(200)).body.total).toBe(25000);
    await prisma.menuItem.update({ where: { id: menu.id }, data: { active: false } });
    await addDraft({ menuItemId: menu.id, qty: 2 }).expect(404);
  });

  it('waiter cancellation immediately updates the bill, invoice, status and reason', async () => {
    const { owner, session, item } = await openTab();
    await owner.post(`/api/items/${item.id}/confirm`).send({}).expect(200);
    expect((await buildPrintableBill(session.id)).total).toBe(25000);
    await post(waiterToken, `/api/staff/items/${item.id}/request-void`, { reason: 'Drink spilled' }).expect(200);
    expect((await prisma.orderItem.findUnique({ where: { id: item.id } })).status).toBe('VOIDED');
    const bill = (await owner.get('/api/session/bill').expect(200)).body;
    expect(bill.total).toBe(0);
    expect(bill.blockers).toBe(0);
    const invoice = await buildPrintableBill(session.id);
    expect(invoice.total).toBe(0);
    expect(invoice.receiptLines).toEqual([]);
    expect(invoice.lines).toEqual([]);
    const log = await prisma.auditLog.findFirst({ where: { sessionId: session.id, action: 'ITEM_CANCELLED' } });
    expect(log.data.reason).toBe('Drink spilled');
    await post(waiterToken, `/api/staff/items/${item.id}/request-void`, { reason: 'Again' }).expect(409);
    await owner.post(`/api/items/${item.id}/void-decision`).send({ approve: false }).expect(409);
  });

});

describe('sessions & membership', () => {
  it('second device scanning the QR -> unapproved member, cannot confirm', async () => {
    const { owner, item, token } = await openTab();
    const guest = device();
    await guest.post(`/api/r/${token}/scan`).send({}).expect(202);
    const me = await guest.get('/api/session/current').expect(200);
    expect(me.body.tab.pending).toBe(true);
    expect(me.body.tab.items).toBeUndefined();
    await guest.post(`/api/items/${item.id}/confirm`).send({}).expect(403);
    await guest.post(`/api/items/${item.id}/dispute`).send({}).expect(403);

    const pending = (await owner.get('/api/session/current')).body.tab.pendingMembers;
    expect(pending).toHaveLength(1);
    await owner.post(`/api/members/${pending[0].id}/approve`).send({}).expect(200);
    await guest.post('/api/session/request-bill').send({}).expect(403);
    await guest.post(`/api/items/${item.id}/confirm`).send({}).expect(200);
    expect((await guest.get('/api/session/current')).body.tab.rounds[0].ackCode).toBe((await owner.get('/api/session/current')).body.tab.rounds[0].ackCode);
  });

  it('owner denies a join request without closing the shared tab; denied guest loses access', async () => {
    const { owner, item, session } = await openTab();
    const guest = device();
    const inv = (await owner.post('/api/session/invite').send({})).body;
    await guest.post(`/api/j/${inv.token}/scan`).send({}).expect(200);
    const pending = (await owner.get('/api/session/current')).body.tab.pendingMembers[0];
    await guest.post(`/api/members/${pending.id}/deny`).send({}).expect(403);
    const otherBooking = (await seat(table.id, [3, 4])).body.id;
    await addDraft({ menuItemId: menu.id, qty: 1 }, waiterToken, otherBooking).expect(201);
    const otherRound = (await sendRound(otherBooking).expect(200)).body;
    const otherOwner = device();
    await otherOwner.post(`/api/r/${otherRound.token}/scan`).send({}).expect(200);
    await otherOwner.post(`/api/members/${pending.id}/deny`).send({}).expect(404);
    await owner.post(`/api/members/${pending.id}/deny`).send({}).expect(200);
    expect((await guest.get('/api/session/current')).body.tab).toBeNull();
    await guest.post(`/api/items/${item.id}/confirm`).send({}).expect(404);
    await guest.post('/api/session/request-bill').send({}).expect(404);
    const tab = (await owner.get('/api/session/current')).body.tab;
    expect(tab.session.status).toBe('OPEN');
    expect(tab.pendingMembers).toHaveLength(0);
    expect(tab.items).toHaveLength(1);
    expect(await prisma.auditLog.count({ where: { sessionId: session.id, action: 'MEMBER_DENIED' } })).toBe(1);
    await owner.post(`/api/members/${tab.me.id}/deny`).send({}).expect(409);
    await owner.post(`/api/members/${pending.id}/approve`).send({}).expect(404);
  });

  it('only one active session per table under concurrent scans', async () => {
    await addDraft().expect(201);
    const { token } = (await sendRound()).body;
    const [a, b] = [device(), device()];
    await Promise.all([a.post(`/api/r/${token}/scan`).send({}), b.post(`/api/r/${token}/scan`).send({})]);
    expect(await prisma.session.count({ where: { status: 'OPEN' } })).toBe(1);
    expect(await prisma.member.count({ where: { isOwner: true } })).toBe(1);
  });

  it('reset requires manager and non-empty reason', async () => {
    const { session } = await openTab();
    await post(waiterToken, `/api/admin/sessions/${session.id}/reset`, { reason: 'x' }).expect(403);
    await post(managerToken, `/api/admin/sessions/${session.id}/reset`, { reason: '  ' }).expect(400);
    await post(managerToken, `/api/admin/sessions/${session.id}/reset`, { reason: 'guest left' }).expect(200);
  });
});

describe('billing', () => {
  it('bill total excludes pending and rejected/cancelled items', async () => {
    const { owner, item } = await openTab();
    const ids = [item.id, ...(await moreItems(owner, 3))];
    await owner.post(`/api/items/${ids[0]}/confirm`).send({}).expect(200); // counts
    await owner.post(`/api/items/${ids[1]}/dispute`).send({}).expect(200);
    await post(waiterToken, `/api/staff/items/${ids[2]}/request-void`, { reason: 'oops' }).expect(200);
    const bill = (await owner.get('/api/session/bill').expect(200)).body; // ids[3] stays PENDING
    expect(bill.total).toBe(25000);
    expect(bill.blockers).toBe(0);
  });

  it('rejected items do not require manager resolution to close', async () => {
    const { owner, session, item } = await openTab();
    await owner.post(`/api/items/${item.id}/dispute`).send({}).expect(200);
    await verifyAll(owner);
    await owner.post('/api/session/request-bill').send({}).expect(200);
    expect((await owner.get('/api/session/bill')).body).toMatchObject({ total: 0, blockers: 0 });
    expect((await request(app).get('/api/admin/disputes').set(auth(managerToken))).body.disputes).toHaveLength(0);
    await post(managerToken, `/api/admin/sessions/${session.id}/close`, { method: 'CASH' }).expect(200);
  });
});

describe('audit log', () => {
  it('every mutation creates exactly one AuditLog row (scan that starts a tab = 2: tab + round)', async () => {
    const steps = [];
    const measure = async (name, fn) => {
      const before = await logCount();
      await fn();
      steps.push([name, (await logCount()) - before]);
    };
    const owner = device();
    const guest = device();
    let item, token;
    await measure('add item', async () => { item = (await addDraft().expect(201)).body; });
    await measure('note on draft', async () => { await post(waiterToken, `/api/staff/items/${item.id}/note`, { note: 'hi' }).expect(200); });
    await measure('send round', async () => { token = (await sendRound().expect(200)).body.token; });
    await measure('owner scan (start tab + claim)', async () => { await owner.post(`/api/r/${token}/scan`).send({}).expect(200); });
    await measure('guest join request', async () => { await guest.post(`/api/r/${token}/scan`).send({}).expect(202); });
    const guestMember = await prisma.member.findFirst({ where: { isOwner: false } });
    const session = await prisma.session.findFirst();
    await measure('approve member', async () => { await owner.post(`/api/members/${guestMember.id}/approve`).send({}).expect(200); });
    await measure('dispute', async () => { await guest.post(`/api/items/${item.id}/dispute`).send({}).expect(200); });
    // A pre-existing dispute still supports the legacy manager resolution path.
    await prisma.orderItem.update({ where: { id: item.id }, data: { status: 'DISPUTED' } });
    await measure('resolve', async () => { await post(managerToken, `/api/admin/items/${item.id}/resolve`, { toStatus: 'CONFIRMED', reason: 'ok' }).expect(200); });
    await measure('request void', async () => { await post(waiterToken, `/api/staff/items/${item.id}/request-void`, { reason: 'r' }).expect(200); });
    const code = (await owner.get('/api/session/current')).body.tab.rounds[0].ackCode;
    await measure('ack round', async () => { await post(waiterToken, '/api/staff/rounds/ack', { code }).expect(200); });
    await measure('request bill', async () => { await owner.post('/api/session/request-bill').send({}).expect(200); });
    await measure('close', async () => { await post(managerToken, `/api/admin/sessions/${session.id}/close`, { method: 'CASH' }).expect(200); });
    const expected = { 'owner scan (start tab + claim)': 2 };
    for (const [name, n] of steps) expect([name, n]).toEqual([name, expected[name] ?? 1]);
  });

  it('confirm-all writes one row per item changed', async () => {
    const { owner } = await openTab();
    await moreItems(owner, 2);
    const before = await logCount();
    await owner.post('/api/items/confirm-all').send({}).expect(200);
    expect((await logCount()) - before).toBe(3);
  });

  it('failed mutations write nothing', async () => {
    const { owner, item } = await openTab();
    const before = await logCount();
    await owner.post(`/api/items/${item.id}/void-decision`).send({ approve: true }).expect(409);
    await addDraft({ menuItemId: 'nope', qty: 1 }).expect(404);
    await post(waiterToken, '/api/staff/rounds/ack', { code: '000000' }).expect(404);
    expect(await logCount()).toBe(before);
  });
});

describe('tables & seats (manager)', () => {
  it('only the manager can add / edit tables', async () => {
    await post(waiterToken, '/api/admin/tables', { name: 'T9', seats: 4 }).expect(403);
    await post(managerToken, '/api/admin/tables', { name: 'T9', seats: 4 }).expect(201);
    await post(managerToken, '/api/admin/tables', { name: 'T9', seats: 4 }).expect(409); // duplicate name
    await post(managerToken, '/api/admin/tables', { name: 'T10', seats: 0 }).expect(400);
    const list = (await request(app).get('/api/admin/tables').set(auth(managerToken)).expect(200)).body.tables;
    expect(list.map((t) => t.name)).toEqual(['T1', 'T9']);
    await request(app).get('/api/admin/tables').set(auth(waiterToken)).expect(403);
  });

  it('bulk-add continues numbering', async () => {
    const r = await post(managerToken, '/api/admin/tables/bulk', { count: 3, seats: 4 }).expect(201);
    expect(r.body.created).toEqual(['T2', 'T3', 'T4']);
  });

  it('cannot shrink below an occupied seat or deactivate a table with guests', async () => {
    const patch = (body) => request(app).patch(`/api/admin/tables/${table.id}`).set(auth(managerToken)).send(body);
    await patch({ seats: 1 }).expect(409); // seats 1,2 are booked
    await patch({ seats: 2 }).expect(200);
    await patch({ active: false }).expect(409);
  });

  it('two parties share one table on different seats, each with its own tab', async () => {
    const other = (await seat(table.id, [5, 6], { customerName: 'Anu', customerPhone: '98765 43210' }).expect(201)).body.id;
    await seat(table.id, [2, 3]).expect(409); // seat 2 already taken by default party
    await seat(table.id, [7]).expect(400); // table only has 6 seats
    const a = device(); const b = device();
    await order(a); // default party (seats 1,2)
    const t2 = (await addDraft({ menuItemId: menu.id, qty: 3 }, waiterToken, other)).body;
    const { token } = (await sendRound(other)).body;
    await b.post(`/api/r/${token}/scan`).send({}).expect(200);
    expect(await prisma.session.count({ where: { status: 'OPEN' } })).toBe(2);
    const tabB = (await b.get('/api/session/current')).body.tab;
    expect(tabB.items).toHaveLength(1);
    expect(tabB.session.seats).toEqual([5, 6]);
    expect(tabB.me.name).toBe('Anu'); // booking name carried over to the owner
    expect((await a.get('/api/session/current')).body.tab.items).toHaveLength(1); // no leakage between parties
    expect(t2.id).toBeTruthy();
  });

  it('name is optional; mobile is required and a bad mobile is rejected; phone never enters the audit log', async () => {
    await seat(table.id, [4], { customerPhone: '12' }).expect(400);
    await seat(table.id, [4], { customerName: '', customerPhone: '' }).expect(400);
    await seat(table.id, [4], { customerName: '' }).expect(201);
    await seat(table.id, [5], { customerPhone: '+91 98765-43210' }).expect(201);
    const row = await prisma.booking.findFirst({ where: { seats: { has: 5 } } });
    expect(row.customerPhone).toBe('+919876543210');
    expect(JSON.stringify(await prisma.auditLog.findMany())).not.toContain('9876543210');
  });

  it('seats free up again after the tab closes; unstarted booking can be cancelled', async () => {
    const { owner, session } = await openTab();
    await seat(table.id, [1]).expect(409);
    await post(waiterToken, `/api/staff/bookings/${booking}/cancel`).expect(409); // already started
    await verifyAll(owner);
    await owner.post('/api/session/request-bill').send({}).expect(200);
    await post(waiterToken, `/api/staff/sessions/${session.id}/close`, { method: 'CASH' }).expect(200);
    await seat(table.id, [1]).expect(201);
    const fresh = (await seat(table.id, [4]).expect(201)).body.id;
    await post(waiterToken, `/api/staff/bookings/${fresh}/cancel`).expect(200);
    await seat(table.id, [4]).expect(201);
    expect(session.id).toBeTruthy();
  });
});

describe('closing a tab', () => {
  it('owner or waiter can close only after the bill is requested and nothing is unresolved', async () => {
    const { owner, session, item } = await openTab();
    await post(waiterToken, `/api/staff/sessions/${session.id}/close`, { method: 'CASH' }).expect(409);
    await owner.post(`/api/items/${item.id}/dispute`).send({}).expect(200);
    await verifyAll(owner);
    await owner.post('/api/session/request-bill').send({}).expect(200);
    expect((await owner.get('/api/session/bill')).body.blockers).toBe(0);
    await post(waiterToken, `/api/staff/sessions/${session.id}/close`, { method: 'CASH' }).expect(200);
    expect((await prisma.booking.findUnique({ where: { id: booking } })).status).toBe('CLOSED');
    const log = await prisma.auditLog.findFirst({ where: { action: 'SESSION_CLOSED' } });
    expect(log.actorType).toBe('STAFF');
    expect(log.data).toMatchObject({ method: 'CASH', paidTotal: 0 });
    const closed = await prisma.session.findUnique({ where: { id: session.id } });
    expect(closed.paymentMethod).toBe('CASH');
    // Polling/reloading after payment must retain completion, not return the scan screen.
    for (let refresh = 0; refresh < 2; refresh += 1) {
      const result = await owner.get('/api/session/current').expect(200);
      expect(result.body.tab.session).toMatchObject({ id: session.id, status: 'CLOSED', paymentMethod: 'CASH' });
    }
    // A completed view must never grant permission to modify the old session.
    await owner.post('/api/session/request-bill').send({}).expect(404);
    await owner.post(`/api/items/${item.id}/confirm`).send({}).expect(404);
  });

  it('payment is recorded with a server-calculated total; method is mandatory for staff', async () => {
    const { owner, session, item } = await openTab();
    await owner.post(`/api/items/${item.id}/confirm`).send({}).expect(200);
    await verifyAll(owner);
    await owner.post('/api/session/request-bill').send({}).expect(200);
    await post(managerToken, `/api/admin/sessions/${session.id}/close`, {}).expect(400); // no method
    await post(managerToken, `/api/admin/sessions/${session.id}/close`, { method: 'CASH', total: 1 }).expect(400); // client can't send amounts
    await post(managerToken, `/api/admin/sessions/${session.id}/close`, { method: 'UPI' }).expect(200);
    const row = await prisma.session.findUnique({ where: { id: session.id } });
    expect([row.paymentMethod, row.paidTotal]).toEqual(['UPI', 25000]);
  });

  it('customers have no close endpoint at all (the waiter takes payment and closes)', async () => {
    const { owner, token } = await openTab();
    const guest = device();
    await guest.post(`/api/r/${token}/scan`).send({}).expect(202);
    await verifyAll(owner);
    await owner.post('/api/session/request-bill').send({}).expect(200);
    await owner.post('/api/session/close').send({}).expect(404);
    await guest.post('/api/session/close').send({}).expect(404);
  });
});

describe('staff PIN change', () => {
  it('needs the current PIN, rejects weak/same PINs, then the new PIN works and the old does not', async () => {
    const change = (body, tok = waiterToken) => post(tok, '/api/staff/change-pin', body);
    await change({ currentPin: '0000', newPin: '4821' }).expect(401); // wrong current PIN
    await change({ currentPin: '1234', newPin: '1234' }).expect(400); // same
    await change({ currentPin: '1234', newPin: '9999' }).expect(400); // obvious
    await change({ currentPin: '1234', newPin: '48', extra: 1 }).expect(400);
    const before = await logCount();
    await change({ currentPin: '1234', newPin: '4821' }).expect(200);
    expect((await logCount()) - before).toBe(1);
    await request(app).post('/api/staff/login').send({ name: 'Ravi', pin: '1234' }).expect(401);
    await request(app).post('/api/staff/login').send({ name: 'Ravi', pin: '4821' }).expect(200);
    await request(app).post('/api/staff/change-pin').send({ currentPin: '4821', newPin: '5930' }).expect(401); // no token
    expect(JSON.stringify(await prisma.auditLog.findMany())).not.toContain('4821'); // PINs never logged
  });
});

describe('consolidated bill & bill history', () => {
  it('bill separates rounds with confirmation times across customer, manager and print views', async () => {
    const { owner, session, item } = await openTab();
    await owner.post(`/api/items/${item.id}/confirm`).send({}).expect(200);
    const more = await moreItems(owner, 2); // Complete round 1 before starting round 2.
    await owner.post(`/api/items/${more[0]}/confirm`).send({}).expect(200);
    await owner.post(`/api/items/${more[1]}/dispute`).send({}).expect(200);
    await verifyAll(owner);
    await owner.post('/api/session/request-bill').send({}).expect(200);
    const bill = (await owner.get('/api/session/bill').expect(200)).body;
    expect(bill.lines).toEqual([{ name: 'Beer', price: 25000, qty: 2, amount: 50000, discount: 0, offer: null }]);
    expect(bill.rounds).toHaveLength(2);
    expect(bill.rounds.map((r) => r.name)).toEqual(['Round 1', 'Round 2']);
    for (const round of bill.rounds) {
      expect(round.lines).toEqual([{ name: 'Beer', price: 25000, qty: 1, amount: 25000, discount: 0, offer: null }]);
      expect(round.total).toBe(25000);
    }
    const confirmations = await prisma.auditLog.findMany({ where: { sessionId: session.id, action: 'ITEM_CONFIRMED' }, orderBy: { createdAt: 'asc' } });
    expect(bill.rounds.map((r) => r.confirmedAt)).toEqual(confirmations.map((log) => log.createdAt.toISOString()));
    expect(bill.rounds.reduce((sum, r) => sum + r.total, 0)).toBe(bill.total);
    const printed = (await request(app).get(`/api/staff/sessions/${session.id}/bill`).set(auth(waiterToken)).expect(200)).body;
    expect(printed.rounds).toEqual(bill.rounds);


    await request(app).get(`/api/admin/sessions/${session.id}/bill`).set(auth(waiterToken)).expect(403);
    const d = (await request(app).get(`/api/admin/sessions/${session.id}/bill`).set(auth(managerToken)).expect(200)).body;
    expect(d.bill.total).toBe(50000);
    expect(d.bill.rounds).toEqual(bill.rounds);
    expect(d.notBilled).toHaveLength(1);
    expect(d.notBilled[0].status).toBe('VOIDED');
    expect(d.batches.length).toBeGreaterThanOrEqual(2);
    expect(d.session.seats).toEqual([1, 2]);
  });

  it('history filters by table and status', async () => {
    const other = await prisma.table.create({ data: { name: 'T2', seats: 4 } });
    const { owner, session } = await openTab();
    await verifyAll(owner);
    await owner.post('/api/session/request-bill').send({}).expect(200);
    await post(managerToken, `/api/admin/sessions/${session.id}/close`, { method: 'CASH' }).expect(200);
    const get = (qs) => request(app).get(`/api/admin/sessions${qs}`).set(auth(managerToken)).expect(200).then((r) => r.body.sessions);
    expect(await get(`?tableId=${table.id}&status=CLOSED`)).toHaveLength(1);
    expect(await get(`?tableId=${other.id}`)).toHaveLength(0);
    expect(await get('?status=ACTIVE')).toHaveLength(0);
    expect(await get('?from=2000-01-01&to=2100-01-01')).toHaveLength(1);
    await request(app).get('/api/admin/sessions?status=BAD').set(auth(managerToken)).expect(400);
  });
});

describe('verify only with the customer\'s scan', () => {
  it('waiter cannot verify a batch without scanning the customer code; wrong-batch code refused', async () => {
    const { owner, item } = await openTab();
    const round = (await owner.get('/api/session/current')).body.tab.rounds[0];
    const code = round.ackCode;
    await post(waiterToken, `/api/staff/rounds/${round.id}/verify`).expect(404); // the no-scan shortcut no longer exists
    await post(waiterToken, '/api/staff/rounds/ack', { code, roundId: round.id }).expect(409); // customer has not confirmed yet
    await owner.post(`/api/items/${item.id}/confirm`).send({}).expect(200);
    await post(waiterToken, '/api/staff/rounds/ack', { code, roundId: 'some-other-batch' }).expect(409); // belongs to a different batch
    const before = await logCount();
    await post(waiterToken, '/api/staff/rounds/ack', { code, roundId: round.id }).expect(200); // the scan
    expect((await logCount()) - before).toBe(1);
    expect((await prisma.auditLog.findFirst({ where: { action: 'ROUND_ACKNOWLEDGED' } })).data.manual).toBeUndefined();
    expect((await owner.get('/api/session/bill')).body.total).toBe(25000);
  });

  it('manager override (customer phone lost): reason mandatory, logged as manual, waiter cannot', async () => {
    const { owner, item } = await openTab();
    const round = (await owner.get('/api/session/current')).body.tab.rounds[0];
    await owner.post(`/api/items/${item.id}/confirm`).send({}).expect(200);
    await post(waiterToken, `/api/admin/rounds/${round.id}/verify`, { reason: 'phone lost' }).expect(403);
    await post(managerToken, `/api/admin/rounds/${round.id}/verify`, {}).expect(400);
    await post(managerToken, `/api/admin/rounds/${round.id}/verify`, { reason: 'x' }).expect(400);
    await post(managerToken, `/api/admin/rounds/${round.id}/verify`, { reason: 'customer phone lost' }).expect(200);
    const log = await prisma.auditLog.findFirst({ where: { action: 'ROUND_ACKNOWLEDGED' } });
    expect(log.data).toMatchObject({ manual: true, reason: 'customer phone lost' });
    await post(managerToken, `/api/admin/rounds/${round.id}/verify`, { reason: 'again please' }).expect(409);
  });

  it('waiter can re-show a join QR for a started tab; a new phone only becomes a pending member', async () => {
    const { owner } = await openTab();
    const ov = (await request(app).get(`/api/staff/bookings/${booking}`).set(auth(waiterToken)).expect(200)).body;
    expect(ov.joinToken).toBeTruthy();
    const phone2 = device();
    await phone2.post(`/api/r/${ov.joinToken}/scan`).send({}).expect(202);
    expect((await phone2.get('/api/session/current')).body.tab.pending).toBe(true);
    expect((await owner.get('/api/session/current')).body.tab.pendingMembers).toHaveLength(1);
    // no tab yet -> nothing to rejoin
    const fresh = (await seat(table.id, [5])).body.id;
    expect((await request(app).get(`/api/staff/bookings/${fresh}`).set(auth(waiterToken))).body.joinToken).toBe(null);
  });
});

describe('customer escaped (left without paying)', () => {
  it('waiter or manager closes the tab with a reason; unpaid amount recorded; seats free; flagged for the manager', async () => {
    const { owner, session, item } = await openTab();
    await owner.post(`/api/items/${item.id}/confirm`).send({}).expect(200);
    const more = await moreItems(owner, 1); // second item stays PENDING, unresolved items must not block this
    await owner.post(`/api/items/${more[0]}/dispute`).send({}).expect(200);
    const esc = (body, tok = waiterToken, id = session.id) => post(tok, `/api/staff/sessions/${id}/escaped`, body);

    await esc({}).expect(400); // reason is mandatory
    await esc({ reason: 'ab' }).expect(400); // too short
    await esc({ reason: 'left without paying', amount: 0 }).expect(400); // strict
    await owner.post(`/api/staff/sessions/${session.id}/escaped`).send({ reason: 'I left' }).expect(403); // customers can't
    await esc({ reason: 'left without paying' }, managerToken).expect(403); // wrong route for the manager token

    const before = await logCount();
    await esc({ reason: 'Left without paying' }).expect(200);
    expect((await logCount()) - before).toBe(1);
    const row = await prisma.session.findUnique({ where: { id: session.id } });
    expect([row.status, row.paymentMethod, row.paidTotal, row.unpaidTotal]).toEqual(['CLOSED', 'ESCAPED', 0, 25000]);
    const log = await prisma.auditLog.findFirst({ where: { action: 'SESSION_ESCAPED' } });
    expect(log.data).toMatchObject({ reason: 'Left without paying', unpaidTotal: 25000, unresolved: 0 });
    expect((await prisma.booking.findUnique({ where: { id: booking } })).status).toBe('CLOSED');
    await esc({ reason: 'again please' }).expect(409); // already closed
    await seat(table.id, [1]).expect(201); // seat is free again

    const list = (await request(app).get('/api/admin/sessions?payment=ESCAPED').set(auth(managerToken)).expect(200)).body.sessions;
    expect(list).toHaveLength(1);
    expect(list[0].unpaidTotal).toBe(25000);
  });

  it('manager can mark escaped too, from any state (even BILLING)', async () => {
    const { owner, session } = await openTab();
    await verifyAll(owner);
    await owner.post('/api/session/request-bill').send({}).expect(200);
    await post(managerToken, `/api/admin/sessions/${session.id}/escaped`, { reason: 'ran out the back' }).expect(200);
    await post(waiterToken, `/api/admin/sessions/${session.id}/escaped`, { reason: 'ran out the back' }).expect(403);
  });
});

describe('anti-fraud: staff cannot pose as the customer', () => {
  it('a phone that logged in as staff cannot scan a round QR or an invite (cookie marker)', async () => {
    const { token } = await openTab();
    const waiterPhone = request.agent(app);
    const login = await waiterPhone.post('/api/staff/login').send({ name: 'Ravi', pin: '1234' }).expect(200);
    expect(login.headers['set-cookie'].join(';')).toMatch(/staffDevice=1; .*HttpOnly/);
    await waiterPhone.post(`/api/r/${token}/scan`).send({}).expect(403);
    await waiterPhone.post('/api/j/anything/scan').send({}).expect(403);
    expect(await prisma.member.count()).toBe(1); // only the real owner
  });

  it('waiter report flags a waiter whose items customers keep rejecting; manager only', async () => {
    const { owner } = await openTab();
    const ids = await moreItems(owner, 5);
    for (const id of ids.slice(0, 3)) await owner.post(`/api/items/${id}/dispute`).send({}).expect(200);
    await request(app).get('/api/admin/reports/waiters').set(auth(waiterToken)).expect(403);
    const rep = (await request(app).get('/api/admin/reports/waiters?days=7').set(auth(managerToken)).expect(200)).body.waiters;
    const w = rep.find((x) => x.name === 'Ravi');
    expect(w.rejectedByCustomers).toBe(3);
    expect(w.itemsAdded).toBeGreaterThanOrEqual(6);
    expect(w.rejectRate).toBeGreaterThanOrEqual(40);
    expect(w.flagged).toBe(true);
  });
});

describe('customer page shows what the waiter entered; smart join by owner invite', () => {
  it('owner sees the full mobile, other members a masked one, a waiting guest only the host name', async () => {
    const named = (await seat(table.id, [5], { customerName: 'Sathish', customerPhone: '8883839556' })).body.id;
    await addDraft({ menuItemId: menu.id, qty: 1 }, waiterToken, named);
    const { token } = (await sendRound(named)).body;
    const owner = device();
    await owner.post(`/api/r/${token}/scan`).send({}).expect(200);
    let tab = (await owner.get('/api/session/current')).body.tab;
    expect(tab.booking).toEqual({ name: 'Sathish', phone: '8883839556' });

    const guest = device();
    await guest.post(`/api/r/${token}/scan`).send({}).expect(202);
    const waiting = (await guest.get('/api/session/current')).body.tab;
    expect(waiting.host).toBe('Sathish');
    expect(JSON.stringify(waiting)).not.toContain('8883839556');

    const pending = (await owner.get('/api/session/current')).body.tab.pendingMembers[0];
    await owner.post(`/api/members/${pending.id}/approve`).send({}).expect(200);
    tab = (await guest.get('/api/session/current')).body.tab;
    expect(tab.booking.phone).toBe('88••••••56');
  });

  it('friends need owner approval; approved friends confirm but cannot request bills', async () => {
    const { owner, session } = await openTab();
    const guest = device();
    await guest.post('/api/session/invite').send({}).expect(401); // no device cookie / not in a tab yet
    await owner.post('/api/session/invite').send({ x: 1 }).expect(400);
    const inv = (await owner.post('/api/session/invite').send({}).expect(200)).body;
    expect(inv.token).toBeTruthy();

    const before = await logCount();
    await guest.post(`/api/j/${inv.token}/scan`).send({}).expect(200);
    expect((await logCount()) - before).toBe(1);
    const gtab = (await guest.get('/api/session/current')).body.tab;
    expect(gtab.pending).toBe(true);
    expect(gtab.items).toBeUndefined();
    expect(gtab.rounds).toBeUndefined();
    await guest.post('/api/items/confirm-all').send({}).expect(403);
    await guest.post('/api/session/request-bill').send({}).expect(403);
    await guest.post(`/api/j/${inv.token}/scan`).send({}).expect(200);
    expect((await prisma.session.findUnique({ where: { id: session.id } })).inviteUses).toBe(1);
    const pending = (await owner.get('/api/session/current')).body.tab.pendingMembers;
    expect(pending).toHaveLength(1);
    await owner.post(`/api/members/${pending[0].id}/approve`).send({}).expect(200);
    expect((await guest.get('/api/session/current')).body.tab.items).toHaveLength(1);
    await guest.post('/api/session/request-bill').send({}).expect(403);
    // Approved friends can confirm, but owner powers remain restricted.
    await guest.post('/api/session/invite').send({}).expect(403);
    await guest.post('/api/items/confirm-all').send({}).expect(200);
    expect((await prisma.orderItem.findFirst()).status).toBe('CONFIRMED');

    // cap: 5 uses
    for (let i = 0; i < 4; i++) await device().post(`/api/j/${inv.token}/scan`).send({}).expect(200);
    await device().post(`/api/j/${inv.token}/scan`).send({}).expect(410);

    // expiry
    await prisma.session.update({ where: { id: session.id }, data: { inviteExpiresAt: new Date(Date.now() - 1000) } });
    await device().post(`/api/j/${inv.token}/scan`).send({}).expect(410);
    await device().post('/api/j/bogus/scan').send({}).expect(404);
    await post(waiterToken, `/api/j/${inv.token}/scan`).expect(403); // staff JWT
  });

  it('approved invited friends can confirm, reject and show verification codes', async () => {
    const { owner, item } = await openTab();
    const guest = device();
    const inv = (await owner.post('/api/session/invite').send({}).expect(200)).body;
    await guest.post(`/api/j/${inv.token}/scan`).send({}).expect(200);
    const pending = (await owner.get('/api/session/current')).body.tab.pendingMembers[0];
    await owner.post(`/api/members/${pending.id}/approve`).send({}).expect(200);

    await guest.post(`/api/items/${item.id}/confirm`).send({}).expect(200);
    const round = (await guest.get('/api/session/current')).body.tab.rounds[0];
    expect(round.ackCode).toMatch(/^\d{6}$/);
    await post(waiterToken, '/api/staff/rounds/ack', { code: round.ackCode, roundId: round.id }).expect(200);
    expect((await guest.get('/api/session/current')).body.tab.rounds[0].ackCode).toBeNull();

    const [rejectedId] = await moreItems(owner);
    await guest.post(`/api/items/${rejectedId}/dispute`).send({}).expect(200);
    const tab = (await guest.get('/api/session/current')).body.tab;
    expect(tab.items.find((i) => i.id === rejectedId).status).toBe('VOIDED');
    expect(tab.rounds[1].ackCode).toMatch(/^\d{6}$/);
  });

  it('a pending guest scanning the invite still needs owner approval', async () => {
    const { owner, token } = await openTab();
    const guest = device();
    await guest.post(`/api/r/${token}/scan`).send({}).expect(202);
    const inv = (await owner.post('/api/session/invite').send({}).expect(200)).body;
    await guest.post(`/api/j/${inv.token}/scan`).send({}).expect(200);
    expect((await guest.get('/api/session/current')).body.tab.pending).toBe(true);
    expect(await prisma.member.count({ where: { sessionId: (await prisma.session.findFirst()).id } })).toBe(2);
  });
});

describe('collusion detection and customer alerts', () => {
  it('one phone owning 3+ of a waiter\'s tabs, with instant confirms, is flagged on the session list and in the waiter report', async () => {
    const phone = device(); // the "friend"
    const sessions = [];
    for (const seatNo of [1, 3, 4]) {
      const b = seatNo === 1 ? booking : (await seat(table.id, [seatNo])).body.id;
      await addDraft({ menuItemId: menu.id, qty: 1 }, waiterToken, b);
      const { token } = (await sendRound(b)).body;
      await phone.post(`/api/r/${token}/scan`).send({}).expect(200);
      const item = await prisma.orderItem.findFirst({ where: { round: { bookingId: b } } });
      await phone.post(`/api/items/${item.id}/confirm`).send({}).expect(200); // instant: well under 12s
      sessions.push(b);
    }
    const list = (await request(app).get('/api/admin/sessions').set(auth(managerToken)).expect(200)).body.sessions;
    expect(list).toHaveLength(3);
    for (const s of list) expect(s.flags).toEqual(expect.arrayContaining(['REPEAT_OWNER_DEVICE', 'FAST_CONFIRM']));
    expect(list[0].ownerDeviceId).toBeUndefined(); // the device id never leaves the server

    const w = (await request(app).get('/api/admin/reports/waiters').set(auth(managerToken))).body.waiters.find((x) => x.name === 'Ravi');
    expect(w.repeatOwnerDevices).toBe(1);
    expect(w.fastConfirms).toBe(3);
    expect(w.flagged).toBe(true);
    const d = (await request(app).get(`/api/admin/sessions/${list[0].id}/bill`).set(auth(managerToken))).body;
    expect(d.flags).toContain('REPEAT_OWNER_DEVICE');
  });

  it('an ordinary single tab is not flagged', async () => {
    await openTab();
    const s = (await request(app).get('/api/admin/sessions').set(auth(managerToken))).body.sessions[0];
    expect(s.flags).not.toContain('REPEAT_OWNER_DEVICE');
    expect(s.reports).toBe(0);
  });

  it('any member, even one waiting for approval, can report a problem; manager sees it; staff/no-cookie cannot', async () => {
    const { owner, token } = await openTab();
    const guest = device();
    await guest.post(`/api/r/${token}/scan`).send({}).expect(202); // pending
    await guest.post('/api/session/report').send({ note: 'host is not my friend' }).expect(200);
    await guest.post('/api/session/report').send({}).expect(200); // idempotent within 5 min
    expect(await prisma.auditLog.count({ where: { action: 'CUSTOMER_REPORT' } })).toBe(1);
    await owner.post('/api/session/report').send({ extra: 1 }).expect(400);
    await device().post('/api/session/report').send({}).expect(401);
    await post(waiterToken, '/api/session/report').expect(403);
    const s = (await request(app).get('/api/admin/sessions').set(auth(managerToken))).body.sessions[0];
    expect(s.reports).toBe(1);
  });

  it('the customer sees an activity feed: joins, who confirmed, rejects, new batches', async () => {
    const { owner, token, item } = await openTab();
    const guest = device();
    await guest.post(`/api/r/${token}/scan`).send({}).expect(202);
    let act = (await owner.get('/api/session/current')).body.tab.activity;
    expect(act[0]).toMatchObject({ type: 'JOIN_REQ', mine: false });
    const pend = (await owner.get('/api/session/current')).body.tab.pendingMembers[0];
    await owner.post(`/api/members/${pend.id}/approve`).send({}).expect(200);
    await owner.post(`/api/items/${item.id}/confirm`).send({}).expect(200);
    await moreItems(owner); // owner scans the next round before friends can review it
    await guest.post(`/api/items/${(await prisma.orderItem.findFirst({ where: { status: 'PENDING' } })).id}/dispute`).send({}).expect(200);
    act = (await guest.get('/api/session/current')).body.tab.activity;
    const types = act.map((a) => a.type);
    expect(types).toEqual(expect.arrayContaining(['JOINED', 'CONFIRMED', 'BATCH', 'REJECTED']));
    expect(act.find((a) => a.type === 'BATCH').by).toBe('Ravi');
    expect(act.find((a) => a.type === 'REJECTED').mine).toBe(true); // the guest did that one
    expect(act.find((a) => a.type === 'CONFIRMED').mine).toBe(false); // the owner did
    expect((await guest.get('/api/session/current')).body.tab.pending).toBeUndefined();
  });
});

describe('bill for the waiter (print) - customers get no payment link', () => {
  it('customer bill has receipt lines but no UPI link; waiter/manager get printable bill with the UPI link', async () => {
    const { owner, session, item } = await openTab();
    await owner.post(`/api/items/${item.id}/confirm`).send({}).expect(200);
    await verifyAll(owner);
    await owner.post('/api/session/request-bill').send({}).expect(200);
    const mine = (await owner.get('/api/session/bill').expect(200)).body;
    expect(mine.total).toBe(25000);
    expect(JSON.stringify(mine)).not.toMatch(/upi/i);

    const get = (tok) => request(app).get(`/api/staff/sessions/${session.id}/bill`).set(auth(tok));
    const b = (await get(waiterToken).expect(200)).body;
    expect(b.lines).toEqual([{ name: 'Beer', price: 25000, qty: 1, amount: 25000, discount: 0, offer: null }]);
    expect(b.total).toBe(25000);
    expect(b.billNo).toMatch(/^EB-\d{6}-[A-Z0-9]{6}$/);
    expect(b.business.name).toBeTruthy();
    expect(b.upiUri).toContain('am=250.00');
    expect(b.session.seats).toEqual([1, 2]);
    await get(managerToken).expect(200);
    await request(app).get(`/api/staff/sessions/${session.id}/bill`).expect(401);
    await owner.get(`/api/staff/sessions/${session.id}/bill`).expect(403); // a customer cookie is not staff
    await request(app).get('/api/staff/sessions/nope/bill').set(auth(waiterToken)).expect(404);
  });
});

describe('one party spread over several tables (birthday group, one sponsor, one bill)', () => {
  let t2;
  const party = (extra = {}) => seat(table.id, [3, 4, 5, 6], { extraTables: [{ tableId: t2.id, seats: [1, 2] }], partySize: 6, sponsorPays: true, customerName: 'Sponsor', ...extra });
  beforeEach(async () => { t2 = await prisma.table.create({ data: { name: 'T2', seats: 3 } }); });

  it('seats the group on T1 + T2 as ONE booking; both tables show it; seats cannot be double-booked on either table', async () => {
    const id = (await party().expect(201)).body.id;
    const tables = (await request(app).get('/api/staff/tables').set(auth(waiterToken)).expect(200)).body.tables;
    const onT1 = tables.find((t) => t.name === 'T1').bookings.find((b) => b.id === id);
    const onT2 = tables.find((t) => t.name === 'T2').bookings.find((b) => b.id === id);
    expect(onT1.seats).toEqual([3, 4, 5, 6]);
    expect(onT2.seats).toEqual([1, 2]); // seats of the same party on the other table
    expect(onT2.primary).toBe(false);
    expect(onT1.layout).toEqual([{ tableId: table.id, table: 'T1', seats: [3, 4, 5, 6] }, { tableId: t2.id, table: 'T2', seats: [1, 2] }]);
    expect(onT1).toMatchObject({ partySize: 6, sponsorPays: true });

    await seat(t2.id, [2]).expect(409); // T2 seat 2 belongs to the group
    await seat(t2.id, [3]).expect(201); // the free T2 seat is still available
    const r = await seat(table.id, [5], { extraTables: [{ tableId: t2.id, seats: [1] }] }).expect(409);
    expect(r.body.error).toMatch(/T1 seat 5/);
  });

  it('validates every table of the party', async () => {
    await seat(table.id, [3], { extraTables: [{ tableId: table.id, seats: [4] }] }).expect(400); // same table twice
    await seat(table.id, [3], { extraTables: [{ tableId: t2.id, seats: [4] }] }).expect(400); // T2 has 3 seats
    await seat(table.id, [3], { extraTables: [{ tableId: 'nope', seats: [1] }] }).expect(404);
    await prisma.table.update({ where: { id: t2.id }, data: { active: false } });
    await seat(table.id, [3], { extraTables: [{ tableId: t2.id, seats: [1] }] }).expect(404);
    await seat(table.id, [3], { partySize: 0 }).expect(400);
    await post(waiterToken, `/api/staff/tables/${table.id}/bookings`, { seats: [3], extraTables: [{ tableId: t2.id, seats: [1], x: 1 }] }).expect(400); // strict
  });

  it('one customer (sponsor) = one tab = one bill with no split; closing frees BOTH tables', async () => {
    const id = (await party().expect(201)).body.id;
    await addDraft({ menuItemId: menu.id, qty: 6 }, waiterToken, id);
    const { token } = (await sendRound(id)).body;
    const sponsor = device();
    await sponsor.post(`/api/r/${token}/scan`).send({}).expect(200);
    const tab = (await sponsor.get('/api/session/current')).body.tab;
    expect(tab.session.layout.map((g) => `${g.table}:${g.seats.join(',')}`)).toEqual(['T1:3,4,5,6', 'T2:1,2']);
    expect(tab.session.partySize).toBe(6);
    expect(tab.me.name).toBe('Sponsor');
    expect(await prisma.session.count({ where: { bookingId: id } })).toBe(1); // ONE session for the whole group

    await sponsor.post('/api/items/confirm-all').send({}).expect(200);
    await verifyAll(sponsor);
    await sponsor.post('/api/session/request-bill').send({}).expect(200);
    const bill = (await sponsor.get('/api/session/bill').expect(200)).body;
    expect(bill.total).toBe(150000);
    expect(bill.sponsorPays).toBe(true);
    expect(bill.perMember).toBe(null); // sponsor pays everything
    const printable = (await request(app).get(`/api/staff/sessions/${tab.session.id}/bill`).set(auth(waiterToken))).body;
    expect(printable.session.layout).toHaveLength(2);
    expect(printable.partySize).toBe(6);

    await seat(t2.id, [1]).expect(409); // still held
    await post(waiterToken, `/api/staff/sessions/${tab.session.id}/close`, { method: 'CASH' }).expect(200);
    await seat(t2.id, [1]).expect(201); // both tables free again
    await seat(table.id, [3]).expect(201);
  });

  it('without sponsor, the split uses the real head count the waiter entered', async () => {
    const id = (await party({ sponsorPays: false }).expect(201)).body.id;
    await addDraft({ menuItemId: menu.id, qty: 4 }, waiterToken, id);
    const { token } = (await sendRound(id)).body;
    const owner = device();
    await owner.post(`/api/r/${token}/scan`).send({}).expect(200);
    await owner.post('/api/items/confirm-all').send({}).expect(200);
    const bill = (await owner.get('/api/session/bill').expect(200)).body;
    expect([bill.total, bill.memberCount, bill.perMember]).toEqual([100000, 6, 16667]); // 1000.00 / 6, rounded up
  });

  it('a table cannot be shrunk / disabled while a party uses it as its second table; admin list shows the seats', async () => {
    await party().expect(201);
    const patch = (body) => request(app).patch(`/api/admin/tables/${t2.id}`).set(auth(managerToken)).send(body);
    await patch({ seats: 1 }).expect(409);
    await patch({ active: false }).expect(409);
    const list = (await request(app).get('/api/admin/tables').set(auth(managerToken))).body.tables;
    expect(list.find((t) => t.name === 'T2').occupiedSeats).toEqual([1, 2]);
    expect(list.find((t) => t.name === 'T1').occupiedSeats).toEqual([1, 2, 3, 4, 5, 6]); // default party 1,2 + group 3-6
  });

  it('manager history shows the whole layout', async () => {
    const id = (await party().expect(201)).body.id;
    await addDraft({ menuItemId: menu.id, qty: 1 }, waiterToken, id);
    await device().post(`/api/r/${(await sendRound(id)).body.token}/scan`).send({}).expect(200);
    const rows = (await request(app).get('/api/admin/sessions').set(auth(managerToken))).body.sessions;
    const g = rows.find((r) => r.partySize === 6);
    expect(g.layout.map((x) => x.table)).toEqual(['T1', 'T2']);
    expect(g.sponsorPays).toBe(true);
  });
});

describe('waiter can generate the bill too', () => {
  it('waiter/manager request the bill; same effect as the customer, logged with their name; customers cannot use it', async () => {
    const { owner, session, item } = await openTab();
    await owner.post(`/api/items/${item.id}/confirm`).send({}).expect(200);
    const url = `/api/staff/sessions/${session.id}/request-bill`;
    await owner.post(url).send({}).expect(403); // a customer cookie is not staff
    await request(app).post(url).send({}).expect(401);
    await post(waiterToken, url, { x: 1 }).expect(400);
    await post(waiterToken, '/api/staff/sessions/nope/request-bill').expect(409); // no such OPEN session
    await verifyAll(owner);
    const before = await logCount();
    await post(waiterToken, url).expect(200);
    expect((await logCount()) - before).toBe(1);
    expect((await prisma.session.findUnique({ where: { id: session.id } })).status).toBe('BILLING');
    const log = await prisma.auditLog.findFirst({ where: { action: 'BILL_REQUESTED' } });
    expect(log.actorType).toBe('STAFF');
    await post(waiterToken, url).expect(409); // already requested
    await owner.post('/api/session/request-bill').send({}).expect(409);
    expect((await owner.get('/api/session/bill')).body.total).toBe(25000);
    await addDraft().expect(409); // locked, exactly like a customer-requested bill
    const act = (await owner.get('/api/session/current')).body.tab.activity;
    expect(act.find((a) => a.type === 'BILL')).toMatchObject({ by: 'Ravi', mine: false });
  });

  it('a manager can too, recorded as MANAGER', async () => {
    const { owner, session } = await openTab();
    await verifyAll(owner);
    await post(managerToken, `/api/staff/sessions/${session.id}/request-bill`).expect(200);
    expect((await prisma.auditLog.findFirst({ where: { action: 'BILL_REQUESTED' } })).actorType).toBe('MANAGER');
  });
});

describe('menu categories, serving sizes and stock', () => {
  const patch = (url, body) => request(app).patch(url).set(auth(managerToken)).send(body);

  it('keeps November closed bills and waiter sales unchanged after menu price changes, renames and deletion', async () => {
    await post(managerToken, '/api/admin/categories', { name: 'Beer' }).expect(201);
    await prisma.menuItem.update({ where: { id: menu.id }, data: { name: 'EGO CLASH', size: '30 ml', price: 49900 } });
    const { owner, session } = await openTab();
    await verifyAll(owner);
    await owner.post('/api/session/request-bill').send({}).expect(200);
    await post(waiterToken, `/api/staff/sessions/${session.id}/close`, { method: 'CASH' }).expect(200);
    await prisma.session.update({ where: { id: session.id }, data: { createdAt: new Date('2026-11-15T12:00:00+05:30'), closedAt: new Date('2026-11-15T13:00:00+05:30') } });
    const waiter = await prisma.staff.findUnique({ where: { name: 'Ravi' } });
    const checkHistory = async () => {
      const detail = (await request(app).get(`/api/admin/sessions/${session.id}/bill`).set(auth(managerToken)).expect(200)).body;
      expect(detail.bill).toMatchObject({ total: 49900, lines: [{ name: 'EGO CLASH · 30 ml', price: 49900, qty: 1, amount: 49900 }] });
      expect(detail.session.paidTotal).toBe(49900);
      const printed = (await request(app).get(`/api/staff/sessions/${session.id}/bill`).set(auth(waiterToken)).expect(200)).body;
      expect(printed.lines).toEqual(detail.bill.lines);
      expect(printed.total).toBe(49900);
      const history = (await request(app).get('/api/admin/sessions').query({ waiterId: waiter.id, from: '2026-11-01', to: '2026-11-30', status: 'CLOSED' }).set(auth(managerToken)).expect(200)).body;
      expect(history.sessions).toHaveLength(1);
      expect(history.sessions[0].totals.confirmedTotal).toBe(49900);
    };
    await patch(`/api/admin/menu/${menu.id}`, { price: 54900 }).expect(200);
    const nextBooking = (await seat(table.id, [1, 2]).expect(201)).body.id;
    const next = (await addDraft({ menuItemId: menu.id, qty: 1 }, waiterToken, nextBooking).expect(201)).body;
    expect(await prisma.orderItem.findUnique({ where: { id: next.id } })).toMatchObject({ nameSnapshot: 'EGO CLASH · 30 ml', priceSnapshot: 54900 });
    await checkHistory();
    await patch(`/api/admin/menu/${menu.id}`, { name: 'Renamed drink', size: '60 ml', active: false }).expect(200);
    await checkHistory();
    // Catalogue replacement can physically delete menu rows; orders have independent snapshots.
    await prisma.menuItem.delete({ where: { id: menu.id } });
    await checkHistory();
  });

  it('disabling stock blocks new orders but preserves existing sized orders and their bill', async () => {
    await post(managerToken, '/api/admin/categories', { name: 'Whiskey' }).expect(201);
    const created = await post(managerToken, '/api/admin/menu', { name: 'House Whiskey', category: 'Whiskey', size: '60 ml', price: 18000 }).expect(201);
    const id = created.body.id;
    const ordered = await addDraft({ menuItemId: id, qty: 2 }).expect(201);
    await patch(`/api/admin/menu/${id}`, { active: false, price: 22000, name: 'Renamed Whiskey', size: '90 ml' }).expect(200);
    await addDraft({ menuItemId: id, qty: 1 }).expect(404);
    const available = (await request(app).get('/api/menu').set(auth(waiterToken))).body.menu;
    expect(available.some((m) => m.id === id)).toBe(false);
    const stored = await prisma.orderItem.findUnique({ where: { id: ordered.body.id } });
    expect(stored).toMatchObject({ nameSnapshot: 'House Whiskey · 60 ml', priceSnapshot: 18000, qty: 2 });
    const owner = device();
    const sent = (await sendRound().expect(200)).body;
    await owner.post(`/api/r/${sent.token}/scan`).send({}).expect(200);
    await verifyAll(owner);
    const bill = (await owner.get('/api/session/bill').expect(200)).body;
    expect(bill.total).toBe(36000);
    expect(bill.lines[0]).toMatchObject({ name: 'House Whiskey · 60 ml', qty: 2, price: 18000 });
    await owner.post('/api/session/request-bill').send({}).expect(200);
    const session = await prisma.session.findFirst();
    await post(waiterToken, `/api/staff/sessions/${session.id}/close`, { method: 'CASH' }).expect(200);
    expect((await prisma.session.findUnique({ where: { id: session.id } })).paidTotal).toBe(36000);
    expect(await prisma.menuItem.findUnique({ where: { id } })).not.toBeNull();
    await patch(`/api/admin/menu/${id}`, { active: true }).expect(200);
    expect((await request(app).get('/api/menu').set(auth(waiterToken))).body.menu.find((m) => m.id === id)).toMatchObject({ size: '90 ml', price: 22000 });
  });

  it('categories import legacy items, rename together, disable without changing individual stock', async () => {
    const rows = (await request(app).get('/api/admin/categories').set(auth(managerToken)).expect(200)).body.categories;
    const category = rows.find((c) => c.name === 'Beer');
    expect(category).toBeTruthy();
    await patch(`/api/admin/categories/${category.id}`, { name: 'Beers', active: false }).expect(200);
    expect((await prisma.menuItem.findUnique({ where: { id: menu.id } })).category).toBe('Beers');
    expect((await request(app).get('/api/menu').set(auth(waiterToken))).body.menu).toHaveLength(0);
    await addDraft().expect(409);
    await patch(`/api/admin/menu/${menu.id}`, { active: false }).expect(200);
    await patch(`/api/admin/categories/${category.id}`, { active: true }).expect(200);
    await addDraft().expect(404);
    await patch(`/api/admin/menu/${menu.id}`, { active: true }).expect(200);
    await addDraft().expect(201);
  });

  it('validates categories and duplicate servings; stock changes are manager-only', async () => {
    await post(managerToken, '/api/admin/categories', { name: 'Rum' }).expect(201);
    await post(managerToken, '/api/admin/categories', { name: 'rum' }).expect(409);
    const body = { name: 'House Rum', category: 'Rum', size: '30 ml', price: 10000 };
    const first = (await post(managerToken, '/api/admin/menu', body).expect(201)).body.id;
    const second = (await post(managerToken, '/api/admin/menu', { ...body, size: '60 ml' }).expect(201)).body.id;
    await post(managerToken, '/api/admin/menu', { ...body, name: 'house rum' }).expect(409);
    await post(managerToken, '/api/admin/menu', { ...body, category: 'Not a category' }).expect(400);
    await patch(`/api/admin/menu/${second}`, { size: '30 ml' }).expect(409);
    await post(waiterToken, '/api/admin/menu/availability', { ids: [first], active: false }).expect(403);
    await post(managerToken, '/api/admin/menu/availability', { ids: [first, second], active: false }).expect(200);
    await addDraft({ menuItemId: first, qty: 1 }).expect(404);
    await addDraft({ menuItemId: second, qty: 1 }).expect(404);
    await post(managerToken, '/api/admin/menu/availability', { ids: [first, 'missing'], active: true }).expect(404);
    expect((await prisma.menuItem.findUnique({ where: { id: first } })).active).toBe(false);
    await post(managerToken, '/api/admin/menu/availability', { ids: [first, second], active: true }).expect(200);
    await addDraft({ menuItemId: second, qty: 1 }).expect(201);
  });
});

describe('manager waiter management', () => {
  const patch = (id, body, token = managerToken) => request(app).patch(`/api/admin/waiters/${id}`).set(auth(token)).send(body);
  it('manager creates a waiter login; credentials are hashed and never returned or audited', async () => {
    await post(waiterToken, '/api/admin/waiters', { name: 'New Waiter', pin: '7351' }).expect(403);
    await post(managerToken, '/api/admin/waiters', { name: 'New Waiter', pin: '1234' }).expect(400);
    await post(managerToken, '/api/admin/waiters', { name: 'New Waiter', pin: '7351', role: 'MANAGER' }).expect(400);
    for (const pin of ['735', '73512', '735126']) {
      await post(managerToken, '/api/admin/waiters', { name: 'New Waiter', pin }).expect(400);
    }
    const result = await post(managerToken, '/api/admin/waiters', { name: 'New Waiter', pin: '7351' }).expect(201);
    expect(result.body.waiter).toMatchObject({ name: 'New Waiter', active: true });
    expect(result.body.waiter.pinHash).toBeUndefined();
    const row = await prisma.staff.findUnique({ where: { id: result.body.waiter.id } });
    expect(row.role).toBe('WAITER');
    expect(await bcrypt.compare('7351', row.pinHash)).toBe(true);
    await request(app).post('/api/staff/login').send({ name: 'New Waiter', pin: '7351' }).expect(200);
    await post(managerToken, '/api/admin/waiters', { name: 'new waiter', pin: '7351' }).expect(409);
    const list = (await request(app).get('/api/admin/waiters').set(auth(managerToken)).expect(200)).body.waiters;
    expect(list.some((w) => w.name === 'Boss')).toBe(false);
    expect(JSON.stringify(list)).not.toContain('pinHash');
    const logs = await prisma.auditLog.findMany({ where: { action: 'WAITER_CREATED' } });
    expect(JSON.stringify(logs)).not.toContain('7351');
    expect(JSON.stringify(logs)).not.toContain(row.pinHash);
  });
  it('disabling or resetting a waiter revokes old tokens; enabling needs a fresh login', async () => {
    const waiter = await prisma.staff.findFirst({ where: { role: 'WAITER' } });
    await patch(waiter.id, { active: false }).expect(200);
    await request(app).get('/api/menu').set(auth(waiterToken)).expect(401);
    await request(app).post('/api/staff/login').send({ name: 'Ravi', pin: '1234' }).expect(401);
    await patch(waiter.id, { active: true }).expect(200);
    await request(app).get('/api/menu').set(auth(waiterToken)).expect(401);
    const login = await request(app).post('/api/staff/login').send({ name: 'Ravi', pin: '1234' }).expect(200);
    await patch(waiter.id, { pin: '7351' }).expect(200);
    await request(app).get('/api/menu').set(auth(login.body.token)).expect(401);
    await request(app).post('/api/staff/login').send({ name: 'Ravi', pin: '1234' }).expect(401);
    await request(app).post('/api/staff/login').send({ name: 'Ravi', pin: '7351' }).expect(200);
    const manager = await prisma.staff.findFirst({ where: { role: 'MANAGER' } });
    await patch(manager.id, { active: false }).expect(404);
    await patch(waiter.id, { name: 'Boss' }).expect(409);
    await patch(waiter.id, { role: 'MANAGER' }).expect(400);
  });
});

describe('fresh-install supplied menu', () => {
  it('seeds clear serving sizes and only a manager; repeated seed preserves edits and PINs', async () => {
    await prisma.menuItem.deleteMany();
    await prisma.menuCategory.deleteMany();
    await prisma.staff.deleteMany();
    const seed = () => execFileSync(process.execPath, ['prisma/seed.js'], {
      env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL, MANAGER_NAME: 'Demo Manager', MANAGER_PIN: '7351' },
      stdio: 'pipe',
    });
    seed();
    expect(await prisma.menuItem.count()).toBe(MENU.length);
    expect(await prisma.menuCategory.count()).toBe(CATEGORIES.length);
    expect(await prisma.staff.count({ where: { role: 'WAITER' } })).toBe(0);
    expect(await prisma.staff.count({ where: { role: 'MANAGER' } })).toBe(1);
    expect(MENU.every((m) => m.size && Number.isInteger(m.price) && (m.price > 0 || (!m.active && m.priceNote)))).toBe(true);
    expect(new Set(MENU.map((m) => `${m.category}|${m.name}|${m.size}`)).size).toBe(MENU.length);
    const first = await prisma.menuItem.findFirst();
    await prisma.menuItem.update({ where: { id: first.id }, data: { price: 12345, active: false } });
    const manager = await prisma.staff.findFirst();
    const changed = await bcrypt.hash('8264', 4);
    await prisma.staff.update({ where: { id: manager.id }, data: { pinHash: changed } });
    seed();
    expect(await prisma.menuItem.count()).toBe(MENU.length);
    expect(await prisma.menuItem.findUnique({ where: { id: first.id } })).toMatchObject({ price: 12345, active: false });
    expect((await prisma.staff.findUnique({ where: { id: manager.id } })).pinHash).toBe(changed);
  });
});

describe('session history filters', () => {
  const history = (query) => request(app).get('/api/admin/sessions').query(query).set(auth(managerToken));
  it('filters by seating or ordering waiter, including disabled waiters, together with table/status', async () => {
    const { session, item } = await openTab();
    const seatingWaiter = await prisma.staff.findFirst({ where: { role: 'WAITER' } });
    const other = await prisma.staff.create({ data: { name: 'Second waiter', role: 'WAITER', pinHash: 'unused', active: false } });
    await prisma.orderItem.update({ where: { id: item.id }, data: { addedByStaffId: other.id } });
    for (const waiterId of [seatingWaiter.id, other.id]) {
      const res = await history({ waiterId, tableId: table.id, status: 'ACTIVE' }).expect(200);
      expect(res.body.sessions.map((s) => s.id)).toEqual([session.id]);
    }
    expect((await history({ waiterId: other.id, status: 'CLOSED' }).expect(200)).body.sessions).toEqual([]);
    expect((await history({ waiterId: other.id, tableId: 'missing' }).expect(200)).body.sessions).toEqual([]);
    expect((await history({ waiterId: 'missing' }).expect(200)).body.sessions).toEqual([]);
    expect((await history({}).expect(200)).body.sessions).toHaveLength(1);
  });
  it('includes the full India calendar day and rejects reversed ranges', async () => {
    const { session } = await openTab();
    for (const [at, count] of [
      ['2026-11-30T18:29:59.999Z', 0],
      ['2026-11-30T18:30:00.000Z', 1],
      ['2026-12-01T18:29:59.999Z', 1],
      ['2026-12-01T18:30:00.000Z', 0],
    ]) {
      await prisma.session.update({ where: { id: session.id }, data: { createdAt: new Date(at) } });
      expect((await history({ from: '2026-12-01', to: '2026-12-01' }).expect(200)).body.sessions).toHaveLength(count);
    }
    await history({ from: '2026-12-02', to: '2026-12-01' }).expect(400);
  });
});

describe('manager dashboard', () => {
  const now = new Date('2026-12-01T06:30:00Z'); // noon IST
  it('uses India presets and comparable elapsed periods, validating custom dates', () => {
    const today = dashboardRange({ period: 'today' }, now);
    expect(today.start.toISOString()).toBe('2026-11-30T18:30:00.000Z');
    expect(today.previousEnd.toISOString()).toBe('2026-11-30T06:30:00.000Z');
    expect(dashboardRange({ period: 'yesterday' }, now).from).toBe('2026-11-30');
    expect(dashboardRange({ period: 'week' }, now).from).toBe('2026-11-30');
    expect(dashboardRange({ period: 'month' }, now).from).toBe('2026-12-01');
    const range = dashboardRange({ period: 'custom', from: '2026-11-01', to: '2026-11-30' }, now);
    expect(range.days).toBe(30);
    expect(range.end.toISOString()).toBe('2026-11-30T18:30:00.000Z');
    for (const dates of [{ from: '2026-02-30', to: '2026-03-01' }, { from: '2026-12-02', to: '2026-12-02' }, { from: '2026-11-30', to: '2026-11-01' }, { from: '2024-01-01', to: '2026-11-30' }]) {
      expect(() => dashboardRange({ period: 'custom', ...dates }, now)).toThrow();
    }
  });
  it('counts collections once by collector/closed date, keeps live amounts separate, and excludes resets/escaped from sales', async () => {
    const waiter = await prisma.staff.findFirst({ where: { role: 'WAITER' } });
    const manager = await prisma.staff.findFirst({ where: { role: 'MANAGER' } });
    const second = await prisma.staff.create({ data: { name: 'Other waiter', role: 'WAITER', pinHash: 'unused' } });
    let n = 0;
    const make = async ({ amount, method = 'CASH', at = '2026-12-01T04:30:00Z', collector = waiter, ...extra }) => {
      const row = await prisma.session.create({ data: {
        tableId: table.id, ownerDeviceId: 'dashboard-' + ++n, status: 'CLOSED',
        createdAt: new Date('2026-11-28T04:30:00Z'), closedAt: new Date(at),
        paymentMethod: method, paidTotal: amount, ...extra,
      } });
      if (collector) await prisma.auditLog.create({ data: { sessionId: row.id, actorType: collector.role === 'WAITER' ? 'STAFF' : 'MANAGER', actorId: collector.id, action: 'SESSION_CLOSED', data: { paidTotal: amount } } });
      return row;
    };
    await prisma.booking.update({ where: { id: booking }, data: { partySize: 3, status: 'CLOSED' } });
    const first = await make({ amount: 10000, bookingId: booking });
    await make({ amount: 20000, method: 'UPI', collector: second });
    await make({ amount: 30000, method: 'CARD', collector: manager });
    await make({ amount: 4000, method: 'CASH', collector: null }); // legacy unassigned
    await make({ amount: 0, method: 'ESCAPED', unpaidTotal: 40000 });
    await make({ amount: null, method: null, collector: null }); // manager reset
    await make({ amount: 5000, at: '2026-11-30T04:30:00Z' });
    await make({ amount: 99999, at: '2026-11-30T07:30:00Z' }); // previous day after comparison cutoff
    await prisma.orderItem.create({ data: { sessionId: first.id, menuItemId: menu.id, nameSnapshot: 'Beer', priceSnapshot: 10000, qty: 1, addedByStaffId: second.id, status: 'CONFIRMED' } });
    const live = await prisma.session.create({ data: { tableId: table.id, ownerDeviceId: 'live', status: 'BILLING', createdAt: new Date('2026-11-29T04:30:00Z') } });
    await prisma.orderItem.createMany({ data: [
      { sessionId: live.id, menuItemId: menu.id, nameSnapshot: 'Beer', priceSnapshot: 7000, qty: 2, addedByStaffId: waiter.id, status: 'CONFIRMED' },
      { sessionId: live.id, menuItemId: menu.id, nameSnapshot: 'Beer', priceSnapshot: 8000, qty: 1, addedByStaffId: waiter.id, status: 'PENDING' },
    ] });
    await prisma.menuItem.update({ where: { id: menu.id }, data: { active: false } });
    const result = await buildDashboard({ period: 'today' }, now);
    expect(result.summary).toMatchObject({ sales: 64000, previousSales: 5000, bills: 4, average: 16000, customers: 3, missingHeadcounts: 3, unpaid: 40000, openAmount: 14000, openTabs: 1 });
    expect(result.chart.reduce((sum, b) => sum + b.amount, 0)).toBe(64000);
    expect(result.payments.map((p) => p.amount)).toEqual([14000, 20000, 30000]);
    expect(result.otherCollections).toBe(34000);
    expect(result.waiters.find((w) => w.id === waiter.id).amount).toBe(10000);
    expect(result.waiters.find((w) => w.id === second.id).amount).toBe(20000);
    expect(result.stock.count).toBe(1);
    expect(result.actions.map((a) => a.kind)).toEqual(expect.arrayContaining(['CONFIRM', 'PAYMENT', 'LONG_OPEN']));
    const filtered = await buildDashboard({ period: 'today', waiterId: second.id }, now);
    expect(filtered.summary.sales).toBe(20000); // not the bill whose order this waiter entered
    expect(filtered.summary.openTabs).toBe(0);
    expect(filtered.waiters).toHaveLength(1);
  });
  it('requires manager access and returns zero-safe empty dashboard data', async () => {
    await request(app).get('/api/admin/dashboard').set(auth(waiterToken)).expect(403);
    await request(app).get('/api/admin/dashboard').expect(401);
    const res = await request(app).get('/api/admin/dashboard').set(auth(managerToken)).expect(200);
    expect(res.body.summary).toMatchObject({ sales: 0, bills: 0, average: 0, customers: 0, changePercent: null });
    expect(res.body.chart).toHaveLength(24);
    await request(app).get('/api/admin/dashboard?period=custom&from=bad&to=bad').set(auth(managerToken)).expect(400);
  });
});


describe('customer access recovery', () => {
  const issue = (phone = '9876543210') => post(waiterToken, `/api/staff/bookings/${booking}/recovery`, { customerPhone: phone });
  it('restores the same session and items, revokes old owner, and consumes the QR once', async () => {
    const { owner, session } = await openTab();
    const before = await prisma.orderItem.findMany();
    await issue('1234567890').expect(400);
    const grant = (await issue().expect(200)).body;
    const replacement = device();
    await replacement.post(`/api/recover/${grant.token}/scan`).send({}).expect(200);
    const tab = (await replacement.get('/api/session/current')).body.tab;
    expect(tab.me.isOwner).toBe(true);
    expect(tab.session.id).toBe(session.id);
    expect(await prisma.orderItem.findMany()).toEqual(before);
    expect(await prisma.session.count()).toBe(1);
    await owner.post('/api/items/confirm-all').send({}).expect(403);
    await device().post(`/api/recover/${grant.token}/scan`).send({}).expect(410);
    expect(JSON.stringify(await prisma.auditLog.findMany())).not.toContain(grant.token);
  });
  it('invalidates earlier QR, expires grants, and blocks closed sessions', async () => {
    const { session } = await openTab();
    const first = (await issue()).body;
    const second = (await issue()).body;
    await device().post(`/api/recover/${first.token}/scan`).send({}).expect(410);
    const grant = await prisma.auditLog.findFirst({ where: { action: 'ACCESS_RECOVERY_CREATED' }, orderBy: { createdAt: 'desc' } });
    await prisma.auditLog.update({ where: { id: grant.id }, data: { data: { ...grant.data, expiresAt: new Date(0).toISOString() } } });
    await device().post(`/api/recover/${second.token}/scan`).send({}).expect(410);
    const third = (await issue()).body;
    await prisma.session.update({ where: { id: session.id }, data: { status: 'CLOSED' } });
    await device().post(`/api/recover/${third.token}/scan`).send({}).expect(410);
    await issue().expect(409);
  });
  it('allows only one concurrent recovery and rejects unauthenticated issuance', async () => {
    await openTab();
    await request(app).post(`/api/staff/bookings/${booking}/recovery`).send({ customerPhone: '9876543210' }).expect(401);
    const grant = (await issue()).body;
    const results = await Promise.all([device(), device()].map((d) => d.post(`/api/recover/${grant.token}/scan`).send({})));
    expect(results.map((r) => r.status).sort()).toEqual([200, 410]);
    expect(await prisma.member.count({ where: { isOwner: true } })).toBe(1);
  });
});


describe('recovery and history edge cases', () => {
  it('restores billing access without changing totals and refuses staff-device claims', async () => {
    const { session } = await openTab();
    await prisma.session.update({ where: { id: session.id }, data: { status: 'BILLING' } });
    const grant = (await post(waiterToken, `/api/staff/bookings/${booking}/recovery`, { customerPhone: '9876543210' }).expect(200)).body;
    await request(app).post(`/api/recover/${grant.token}/scan`).set('Cookie', 'staffDevice=1').send({}).expect(403);
    const customer = device();
    await customer.post(`/api/recover/${grant.token}/scan`).send({}).expect(200);
    expect((await customer.get('/api/session/current')).body.tab.session.status).toBe('BILLING');
  });
  it('does not transfer a phone away from another active table', async () => {
    await openTab();
    const grant = (await post(waiterToken, `/api/staff/bookings/${booking}/recovery`, { customerPhone: '9876543210' })).body;
    const otherBooking = (await seat(table.id, [3])).body.id;
    await addDraft(undefined, waiterToken, otherBooking);
    const round = (await sendRound(otherBooking)).body;
    const customer = device();
    await customer.post(`/api/r/${round.token}/scan`).send({}).expect(200);
    await customer.post(`/api/recover/${grant.token}/scan`).send({}).expect(409);
  });
  it('paginates older sessions with no duplicates when timestamps match', async () => {
    const createdAt = new Date('2026-11-15T12:00:00Z');
    await prisma.session.createMany({ data: Array.from({ length: 105 }, (_, i) => ({ tableId: table.id, ownerDeviceId: `history-${i}`, status: 'CLOSED', createdAt })) });
    const first = (await request(app).get('/api/admin/sessions?from=2026-11-15&to=2026-11-15').set(auth(managerToken)).expect(200)).body;
    expect(first.sessions).toHaveLength(100);
    expect(first.nextCursor).toBeTruthy();
    const second = (await request(app).get(`/api/admin/sessions?from=2026-11-15&to=2026-11-15&cursor=${first.nextCursor}`).set(auth(managerToken)).expect(200)).body;
    expect(second.sessions).toHaveLength(5);
    expect(second.nextCursor).toBeNull();
    expect(new Set([...first.sessions, ...second.sessions].map((s) => s.id)).size).toBe(105);
  });
});


describe('login casing and pending-round additions', () => {
  it('accepts login names with different casing and surrounding spaces', async () => {
    for (const name of ['ravi', 'RAVI', ' RaVi ']) {
      const response = await request(app).post('/api/staff/login').send({ name, pin: '1234' }).expect(200);
      expect(response.body.staff.name).toBe('Ravi');
    }
    await request(app).post('/api/staff/login').send({ name: 'ravi', pin: '5678' }).expect(401);
  });
  it('keeps the original QR and all items when adding before the first customer scan', async () => {
    await addDraft(); await addDraft();
    const first = (await sendRound()).body;
    await addDraft();
    const next = (await sendRound()).body;
    expect(next.roundId).toBe(first.roundId);
    expect(next.token).toBe(first.token);
    const owner = device();
    await owner.post(`/api/r/${first.token}/scan`).send({}).expect(200);
    const tab = (await owner.get('/api/session/current')).body.tab;
    expect(tab.rounds).toHaveLength(1);
    expect(tab.items).toHaveLength(3);
    expect(await prisma.round.count()).toBe(1);
  });
  it('preserves partial confirmations, then creates a new round once review is complete', async () => {
    const { owner, item } = await openTab();
    await addDraft(); await sendRound();
    await owner.post(`/api/items/${item.id}/confirm`).send({}).expect(200);
    await addDraft(); await sendRound();
    let tab = (await owner.get('/api/session/current')).body.tab;
    expect(tab.rounds).toHaveLength(1);
    expect(tab.items).toHaveLength(3);
    expect(tab.items.find((i) => i.id === item.id).status).toBe('CONFIRMED');
    await owner.post('/api/items/confirm-all').send({}).expect(200);
    await addDraft(); await sendRound();
    tab = (await owner.get('/api/session/current')).body.tab;
    expect(tab.rounds).toHaveLength(2);
    expect(tab.items).toHaveLength(4);
  });
  it('serializes sending with customer confirmation without losing items', async () => {
    const { owner } = await openTab();
    await addDraft();
    const results = await Promise.all([sendRound(), owner.post('/api/items/confirm-all').send({})]);
    expect(results.every((r) => r.status === 200)).toBe(true);
    const tab = (await owner.get('/api/session/current')).body.tab;
    expect(tab.items).toHaveLength(2);
    for (const round of tab.rounds) {
      const items = tab.items.filter((i) => i.roundId === round.id);
      expect(items.length).toBeGreaterThan(0);
    }
  });
});


describe('typed menu and serving tiles', () => {
  it('manages Food categories and rejects inconsistent item types', async () => {
    const category = (await post(managerToken, '/api/admin/categories', { name: 'Meals', type: 'FOOD' }).expect(201)).body;
    const food = (await post(managerToken, '/api/admin/menu', { name: 'Rice', category: 'Meals', type: 'FOOD', origin: 'IMPORTED', size: 'Plate', price: 15000 }).expect(201)).body;
    expect(await prisma.menuItem.findUnique({ where: { id: food.id } })).toMatchObject({ type: 'FOOD', origin: 'NOT_APPLICABLE', size: 'Plate' });
    await post(managerToken, '/api/admin/menu', { name: 'Wrong', category: 'Meals', type: 'BAR', size: 'Glass', price: 10000 }).expect(400);
    await request(app).patch(`/api/admin/categories/${category.id}`).set(auth(managerToken)).send({ type: 'BAR' }).expect(200);
    expect((await prisma.menuItem.findUnique({ where: { id: food.id } })).type).toBe('BAR');
  });
  it('adds multiple servings atomically and rolls back if any serving is unavailable', async () => {
    const bottle = await prisma.menuItem.create({ data: { name: 'Beer', category: 'Beer', size: '650 ml bottle', price: 59900, active: false } });
    const before = await prisma.orderItem.count();
    const entries = [{ menuItemId: menu.id, qty: 2 }, { menuItemId: bottle.id, qty: 1 }];
    await post(waiterToken, `/api/staff/bookings/${booking}/items/batch`, { items: entries }).expect(404);
    expect(await prisma.orderItem.count()).toBe(before);
    await prisma.menuItem.update({ where: { id: bottle.id }, data: { active: true } });
    await post(waiterToken, `/api/staff/bookings/${booking}/items/batch`, { items: entries }).expect(201);
    const items = await prisma.orderItem.findMany();
    expect(items).toHaveLength(2);
    expect(new Set(items.map((i) => i.roundId)).size).toBe(1);
    expect(items.find((i) => i.menuItemId === bottle.id).nameSnapshot).toContain('650 ml bottle');
  });
  it('replaces only catalogue data and keeps existing sessions, bills and staff', async () => {
    await openTab();
    const before = { sessions: await prisma.session.findMany(), items: await prisma.orderItem.findMany(), staff: await prisma.staff.findMany() };
    execFileSync(process.execPath, ['prisma/seed.js', '--replace-menu'], { env: { ...process.env, MANAGER_NAME: 'Boss' }, stdio: 'pipe' });
    expect(await prisma.session.findMany()).toEqual(before.sessions);
    expect(await prisma.orderItem.findMany()).toEqual(before.items);
    expect(await prisma.staff.findMany()).toEqual(before.staff);
    expect(await prisma.menuItem.count()).toBe(MENU.length);
    const bottles = await prisma.menuItem.findMany({ where: { size: '750 ml' } });
    expect(bottles.length).toBeGreaterThan(50);
    expect(bottles.find(m => m.name === 'Antiquity')).toMatchObject({ price: 498000, active: true });
    expect(bottles.find(m => m.name === 'Jimbeam Black')).toMatchObject({ price: 1185400, active: true });
    expect(await prisma.menuItem.findFirst({ where: { name: 'Jimbeam Black', size: '30 ml' } })).toMatchObject({ price: 44900, active: true });
    expect(await prisma.menuItem.count({ where: { name: 'EGO CLASH' } })).toBe(0);
    expect(await prisma.menuItem.count({ where: { category: 'Beer', size: '30 ml' } })).toBe(0);
    expect(await prisma.menuCategory.count({ where: { type: 'FOOD' } })).toBe(FOOD_CATEGORIES.length);
  });
});


describe('food menu import and optional descriptions', () => {
  it('adds supplied foods without replacing drinks or subsequent manager changes', async () => {
    const before = await prisma.menuItem.findUnique({ where: { id: menu.id } });
    const seedFood = () => execFileSync(process.execPath, ['prisma/seed-food.js'], { env: process.env, stdio: 'pipe' });
    seedFood();
    expect(await prisma.menuItem.count({ where: { type: 'FOOD' } })).toBe(FOOD_MENU.length);
    expect(await prisma.menuItem.findUnique({ where: { id: menu.id } })).toEqual(before);
    const curry = await prisma.menuItem.findMany({ where: { name: 'Wok Tossed Black Pepper' }, orderBy: { price: 'asc' } });
    expect(curry.map((item) => [item.size, item.price])).toEqual([['Paneer', 46900], ['Chicken', 48900], ['Fish', 51900], ['Shrimp', 54900]]);
    expect(curry.every((item) => item.description.includes('jasmine rice'))).toBe(true);
    await prisma.menuItem.update({ where: { id: curry[0].id }, data: { price: 45000, description: 'Manager edited description', active: false } });
    seedFood();
    expect(await prisma.menuItem.count({ where: { type: 'FOOD' } })).toBe(FOOD_MENU.length);
    expect(await prisma.menuItem.findUnique({ where: { id: curry[0].id } })).toMatchObject({ price: 45000, description: 'Manager edited description', active: false });
  });
  it('requires name and price while allowing an omitted or cleared description', async () => {
    await post(managerToken, '/api/admin/categories', { name: 'Food Test', type: 'FOOD' }).expect(201);
    const body = { name: 'Soup', price: 15000, category: 'Food Test', type: 'FOOD' };
    const item = (await post(managerToken, '/api/admin/menu', body).expect(201)).body;
    expect((await prisma.menuItem.findUnique({ where: { id: item.id } })).description).toBe('');
    await post(managerToken, '/api/admin/menu', { ...body, name: '' }).expect(400);
    const { price, ...missingPrice } = body;
    await post(managerToken, '/api/admin/menu', missingPrice).expect(400);
    await request(app).patch(`/api/admin/menu/${item.id}`).set(auth(managerToken)).send({ description: 'Warm soup' }).expect(200);
    await request(app).patch(`/api/admin/menu/${item.id}`).set(auth(managerToken)).send({ description: '' }).expect(200);
    expect((await prisma.menuItem.findUnique({ where: { id: item.id } })).description).toBe('');
  });
});


describe('direct draft quantity controls', () => {
  const adjust = (delta, draftRoundId = null) => post(waiterToken, `/api/staff/bookings/${booking}/draft-quantity`, { menuItemId: menu.id, delta, draftRoundId });
  const overview = async () => (await request(app).get(`/api/staff/bookings/${booking}`).set(auth(waiterToken))).body;
  it('persists plus/minus, hides zero quantities and never sends removed draft items', async () => {
    await adjust(1).expect(200); await adjust(1).expect(200);
    let data = await overview();
    expect(data.draft.items[0]).toMatchObject({ menuItemId: menu.id, qty: 2 });
    await adjust(-1, data.draft.id).expect(200);
    expect((await overview()).draft.items[0].qty).toBe(1);
    await adjust(-1, data.draft.id).expect(200);
    expect((await overview()).draft).toBeNull();
    expect(await prisma.orderItem.count()).toBe(1);
    expect((await prisma.orderItem.findFirst()).status).toBe('VOIDED');
    await sendRound().expect(409);
    await adjust(-1).expect(409);
    await adjust(1).expect(200);
    const sent = (await sendRound().expect(200)).body;
    const customer = device();
    await customer.post(`/api/r/${sent.token}/scan`).send({}).expect(200);
    expect((await customer.get('/api/session/current')).body.tab.items).toHaveLength(1);
  });
  it('blocks stale draft edits after send and stock-off increments; permits draft removal', async () => {
    await adjust(1).expect(200);
    const data = await overview();
    await prisma.menuItem.update({ where: { id: menu.id }, data: { active: false } });
    await adjust(1, data.draft.id).expect(409);
    await adjust(-1, data.draft.id).expect(200);
    await prisma.menuItem.update({ where: { id: menu.id }, data: { active: true } });
    await adjust(1).expect(200);
    await sendRound().expect(200);
    await adjust(-1, data.draft.id).expect(409);
    expect((await prisma.orderItem.findFirst({ where: { status: 'PENDING' } })).qty).toBe(1);
  });
  it('serializes concurrent taps and bounds quantities', async () => {
    const replies = await Promise.all([adjust(1), adjust(1), adjust(1)]);
    expect(replies.every((reply) => reply.status === 200)).toBe(true);
    const data = await overview(); expect(data.draft.items[0].qty).toBe(3);
    await prisma.orderItem.update({ where: { id: data.draft.items[0].id }, data: { qty: 50 } });
    await adjust(1).expect(400);
    await adjust(-1).expect(200);
    expect((await overview()).draft.items[0].qty).toBe(49);
  });
});

describe('manager-controlled menu display order', () => {
  it('orders categories and grouped products consistently for manager and waiter without changing saved orders', async () => {
    const { item } = await openTab();
    const snapshot = await prisma.orderItem.findUnique({ where: { id: item.id } });
    // Listing imports legacy categories before they are edited.
    const categories = (await request(app).get('/api/admin/categories').set(auth(managerToken)).expect(200)).body.categories;
    const beer = categories.find((c) => c.name === 'Beer');
    await request(app).patch(`/api/admin/categories/${beer.id}`).set(auth(managerToken)).send({ sortOrder: 20 }).expect(200);
    await post(managerToken, '/api/admin/categories', { name: 'Whisky', sortOrder: 10 }).expect(201);
    const create = async (name, size, sortOrder, price) => (await post(managerToken, '/api/admin/menu', { name, size, sortOrder, price, category: 'Whisky' }).expect(201)).body.id;
    const z60 = await create('Z Reserve', '60 ml', 2, 80000);
    const z30 = await create('Z Reserve', '30 ml', 1, 40000);
    const a30 = await create('A Reserve', '30 ml', 3, 30000);
    const waiterMenu = (await request(app).get('/api/menu').set(auth(waiterToken)).expect(200)).body.menu;
    expect(waiterMenu.map((m) => m.id)).toEqual([z30, z60, a30, menu.id]);
    const adminMenu = (await request(app).get('/api/admin/menu').set(auth(managerToken)).expect(200)).body;
    expect(adminMenu.menu.map((m) => m.id)).toEqual(waiterMenu.map((m) => m.id));
    expect(adminMenu.categories.map((c) => c.name)).toEqual(['Whisky', 'Beer']);
    await request(app).patch(`/api/admin/menu/${menu.id}`).set(auth(managerToken)).send({ sortOrder: 4 }).expect(200);
    // Unrelated edits must not reset the chosen position.
    await request(app).patch(`/api/admin/menu/${menu.id}`).set(auth(managerToken)).send({ active: false }).expect(200);
    expect((await prisma.menuItem.findUnique({ where: { id: menu.id } })).sortOrder).toBe(4);
    expect(await prisma.orderItem.findUnique({ where: { id: item.id } })).toEqual(snapshot);
  });

  it('rejects invalid sort positions and waiter edits', async () => {
    const category = await prisma.menuCategory.create({ data: { name: 'Beer' } });
    for (const sortOrder of [-1, 1.5, 100001, '2']) {
      await request(app).patch(`/api/admin/categories/${category.id}`).set(auth(managerToken)).send({ sortOrder }).expect(400);
      await request(app).patch(`/api/admin/menu/${menu.id}`).set(auth(managerToken)).send({ sortOrder }).expect(400);
    }
    await request(app).patch(`/api/admin/menu/${menu.id}`).set(auth(waiterToken)).send({ sortOrder: 2 }).expect(403);
  });
});


describe('bill discount and tax snapshots', () => {
  it('matches the reference receipt and freezes settings and the paid receipt', async () => {
    const settings = { gstEnabled: true, gstRate: 18, vatEnabled: true, vatRate: 14.5 };
    await request(app).patch('/api/admin/billing-settings').set(auth(managerToken)).send(settings).expect(200);
    await prisma.menuItem.update({ where: { id: menu.id }, data: { price: 21900, type: 'BAR' } });
    const { owner, session } = await openTab();
    const staff = await prisma.staff.findFirst({ where: { role: 'WAITER' } });
    await prisma.orderItem.updateMany({ where: { sessionId: session.id }, data: { qty: 4 } });
    await prisma.orderItem.createMany({ data: [
      { nameSnapshot: 'Fresh Juice', priceSnapshot: 24900, qty: 1, typeSnapshot: 'BEVERAGES' },
      { nameSnapshot: 'Can Juice', priceSnapshot: 16000, qty: 1, typeSnapshot: 'BEVERAGES' },
      { nameSnapshot: 'Egg Burji', priceSnapshot: 36900, qty: 1, typeSnapshot: 'FOOD' },
    ].map(i => ({ ...i, sessionId: session.id, menuItemId: 'fixture', addedByStaffId: staff.id, status: 'CONFIRMED' })) });
    await verifyAll(owner);
    await owner.post('/api/session/request-bill').send({}).expect(200);
    const url = `/api/staff/sessions/${session.id}`;
    const bill = (await request(app).patch(url+'/discount').set(auth(waiterToken)).send({ percent: 20 }).expect(200)).body;
    expect(bill).toMatchObject({ subtotal: 165400, discountAmount: 33080, cgst: 5602, sgst: 5602, vat: 10162, roundOff: 14, total: 153700, itemCount: 7 });
    const customer = (await owner.get('/api/session/bill').expect(200)).body;
    expect(customer.total).toBe(bill.total);
    expect(customer.upiUri).toBeUndefined();
    expect(bill.upiUri).toContain('am=1537.00');
    await request(app).patch('/api/admin/billing-settings').set(auth(managerToken)).send({ ...settings, gstRate: 5, vatEnabled: false }).expect(200);
    expect((await request(app).get(url+'/bill').set(auth(waiterToken))).body.total).toBe(153700);
    await post(waiterToken,url+'/close',{ method: 'CARD', expectedTotal: 165400 }).expect(409);
    await post(waiterToken,url+'/close',{ method: 'CARD', expectedTotal: 153700 }).expect(200);
    expect((await prisma.session.findUnique({ where: { id: session.id } })).paidTotal).toBe(153700);
    const printed = (await request(app).get(url+'/bill').set(auth(waiterToken))).body;
    await prisma.menuItem.delete({ where: { id: menu.id } });
    await prisma.table.update({ where: { id: table.id }, data: { name: 'RENAMED' } });
    expect((await request(app).get(url+'/bill').set(auth(waiterToken))).body).toEqual(printed);
    await request(app).patch(url+'/discount').set(auth(waiterToken)).send({ percent: 10 }).expect(409);
  });
  it('restricts settings to managers, validates percentages and requires a generated bill', async () => {
    const settings = { gstEnabled: false, gstRate: 0, vatEnabled: false, vatRate: 0 };
    await request(app).patch('/api/admin/billing-settings').set(auth(waiterToken)).send(settings).expect(403);
    await request(app).patch('/api/admin/billing-settings').set(auth(managerToken)).send({ ...settings, vatRate: -1 }).expect(400);
    const { owner, session } = await openTab();
    const url = `/api/staff/sessions/${session.id}/discount`;
    await request(app).patch(url).set(auth(waiterToken)).send({ percent: 20 }).expect(409);
    await verifyAll(owner);
    await owner.post('/api/session/request-bill').send({}).expect(200);
    for (const percent of [-1, 101, '20', 0.001, 0.5, 0.99]) await request(app).patch(url).set(auth(waiterToken)).send({ percent }).expect(400);
    await request(app).patch(url).set(auth(waiterToken)).send({ percent: 1 }).expect(200).then(r => expect(r.body.total).toBe(24800));
    await request(app).patch(url).set(auth(waiterToken)).send({ percent: 100 }).expect(200).then(r => expect(r.body.total).toBe(0));
    await request(app).patch(url).set(auth(waiterToken)).send({ percent: 0 }).expect(200).then(r => expect(r.body.total).toBe(25000));
  });
});

describe('scheduled offers (PERCENT & BOGO)', () => {
  it('picks best offer, groups BOGO into one line, locks pricing on send, and preserves confirmed prices on pause', async () => {
    const { isOfferActive } = await import('../src/services/offerService.js');
    // Overnight IST window 22:00 -> 02:00 on 2026-12-05 (Sat, weekday 6) covers 2026-12-06 01:30 IST (2026-12-05T20:00Z)
    const overnight = {
      active: true, startDate: '2026-12-05', endDate: '2026-12-05', weekdays: [6],
      allDay: false, startTime: '22:00', endTime: '02:00',
    };
    expect(isOfferActive(overnight, new Date('2026-12-05T17:00:00Z'))).toBe(true); // 22:30 IST Sat
    expect(isOfferActive(overnight, new Date('2026-12-05T20:00:00Z'))).toBe(true); // 01:30 IST Sun (belongs to Sat startDate)
    expect(isOfferActive(overnight, new Date('2026-12-05T20:30:00Z'))).toBe(false); // 02:00 IST Sun (end exclusive)

    await prisma.menuCategory.upsert({ where: { name: menu.category }, update: {}, create: { name: menu.category, type: menu.type } });
    const istToday = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
    const pctOffer = (await post(managerToken, '/api/admin/offers', {
      name: '20% Beer', kind: 'PERCENT', percent: 20, active: true,
      startDate: istToday, endDate: istToday, weekdays: [0, 1, 2, 3, 4, 5, 6],
      allDay: true, startTime: '00:00', endTime: '23:59',
      scope: 'CATEGORIES', menuItemIds: [], categories: [menu.category],
    }).expect(201)).body.offer;

    const bogoOffer = (await post(managerToken, '/api/admin/offers', {
      name: 'BOGO Beer', kind: 'BOGO', percent: 0, active: true,
      startDate: istToday, endDate: istToday, weekdays: [0, 1, 2, 3, 4, 5, 6],
      allDay: true, startTime: '00:00', endTime: '23:59',
      scope: 'ITEMS', menuItemIds: [menu.id], categories: [],
    }).expect(201)).body.offer;

    // Add two separate 1-qty draft rows for the same item/size -> BOGO (50% off 2) beats 20%
    const offerBooking = (await seat(table.id, [3]).expect(201)).body.id;
    await post(waiterToken, `/api/staff/bookings/${offerBooking}/items`, { menuItemId: menu.id, qty: 1 }).expect(201);
    await post(waiterToken, `/api/staff/bookings/${offerBooking}/items`, { menuItemId: menu.id, qty: 1 }).expect(201);

    const overview = (await request(app).get(`/api/staff/bookings/${offerBooking}`).set(auth(waiterToken)).expect(200)).body;
    expect(overview.draft.offerDiscount).toBe(25000);
    expect(overview.draft.items).toHaveLength(1); // BOGO grouped into 1 line
    expect(overview.draft.items[0]).toMatchObject({ qty: 2, price: 25000, discount: 25000, amount: 25000 });
    expect(overview.draft.items[0].offer).toMatchObject({ id: bogoOffer.id, kind: 'BOGO' });

    // Stale or missing pricingQuote is rejected with 409
    await post(waiterToken, `/api/staff/bookings/${offerBooking}/send`, {}).expect(409);
    const sent = (await post(waiterToken, `/api/staff/bookings/${offerBooking}/send`, { pricingQuote: overview.draft.pricingQuote }).expect(200)).body;

    // Customer scans, confirms, and waiter verifies
    const owner = device();
    await owner.post(`/api/r/${sent.token}/scan`).send({}).expect(200);
    const tab = (await owner.get('/api/session/current').expect(200)).body.tab;
    expect(tab.items[0]).toMatchObject({ qty: 2, discount: 25000, amount: 25000 });
    await verifyAll(owner);

    // Pausing both offers later does NOT alter already-confirmed item pricing
    await request(app).patch(`/api/admin/offers/${bogoOffer.id}`).set(auth(managerToken)).send({ active: false, version: bogoOffer.version }).expect(200);
    await request(app).patch(`/api/admin/offers/${pctOffer.id}`).set(auth(managerToken)).send({ active: false, version: pctOffer.version }).expect(200);

    await owner.post('/api/session/request-bill').send({}).expect(200);
    const custBill = (await owner.get('/api/session/bill').expect(200)).body;
    expect(custBill).toMatchObject({ subtotal: 50000, offerDiscount: 25000, total: 25000 });
    const staffBill = (await request(app).get(`/api/staff/sessions/${tab.session.id}/bill`).set(auth(waiterToken)).expect(200)).body;
    expect(staffBill).toMatchObject({ subtotal: 50000, offerDiscount: 25000, total: 25000 });
    // Manual bill discount excludes already-discounted offer items
    const afterManual = (await request(app).patch(`/api/staff/sessions/${tab.session.id}/discount`).set(auth(waiterToken)).send({ percent: 10 }).expect(200)).body;
    expect(afterManual).toMatchObject({ subtotal: 50000, offerDiscount: 25000, discountAmount: 0, total: 25000 });
  });
});


describe('Manager visibility before customer scan', () => {
  it('shows placed rounds, closes without creating a paid session, preserves history and rejects the old QR', async () => {
    await addDraft().expect(201);
    const sent = (await sendRound().expect(200)).body;
    await request(app).get('/api/admin/bookings').set(auth(waiterToken)).expect(403);
    const list = (await request(app).get('/api/admin/bookings').set(auth(managerToken)).expect(200)).body.bookings;
    expect(list).toHaveLength(1);
    expect(list[0].rounds[0].status).toBe('SENT');
    expect(list[0].rounds[0].items[0].name).toBe('Beer');
    expect(JSON.stringify(list)).not.toContain(sent.token);
    await post(waiterToken, `/api/admin/bookings/${booking}/close`, { reason: 'Left' }).expect(403);
    await post(managerToken, `/api/admin/bookings/${booking}/close`, { reason: ' ' }).expect(400);
    await post(managerToken, `/api/admin/bookings/${booking}/close`, { reason: 'Customer left' }).expect(200);
    expect(await prisma.session.count()).toBe(0);
    expect(await prisma.orderItem.count()).toBe(1);
    await device().post(`/api/r/${sent.token}/scan`).send({}).expect(410);
    const history = (await request(app).get('/api/admin/bookings?status=CLOSED').set(auth(managerToken))).body.bookings;
    expect(history[0].closure.reason).toBe('Customer left');
    await seat(table.id, [1, 2]).expect(201);
  });
  it('does not close a booking after the customer has started the session', async () => {
    await openTab();
    await post(managerToken, `/api/admin/bookings/${booking}/close`, { reason: 'Left' }).expect(409);
    expect((await prisma.booking.findUnique({ where: { id: booking } })).status).toBe('ACTIVE');
    const list = (await request(app).get('/api/admin/bookings').set(auth(managerToken))).body;
    expect(list.bookings).toHaveLength(0);
  });
});

describe('add seats to an ongoing booking', () => {
  const extend = (groups, additionalGuests = 1, id = booking) => post(waiterToken, `/api/staff/bookings/${id}/seats`, { groups, additionalGuests });
  it('keeps the existing session and orders, updates guest count and bill layout', async () => {
    const { owner, session, item } = await openTab();
    await prisma.booking.update({ where: { id: booking }, data: { partySize: 2 } });
    const t2 = await prisma.table.create({ data: { name: 'T2', seats: 4 } });
    await extend([{ tableId: t2.id, seats: [1, 2] }], 2).expect(200);
    const tab = (await owner.get('/api/session/current')).body.tab;
    expect(tab.session.id).toBe(session.id);
    expect(tab.session.partySize).toBe(4);
    expect(tab.session.layout).toHaveLength(2);
    expect(tab.items.some(i => i.id === item.id)).toBe(true);
    expect(await prisma.session.count()).toBe(1);
    await seat(t2.id, [1]).expect(409);
    await extend([{ tableId: t2.id, seats: [3] }]).expect(200);
    const b = await prisma.booking.findUnique({ where: { id: booking } });
    expect(b.extraTables).toEqual([{ tableId: t2.id, seats: [1, 2, 3] }]);
    expect(await prisma.auditLog.count({ where: { action: 'BOOKING_SEATS_ADDED' } })).toBe(2);
    await owner.post('/api/items/confirm-all').send({}).expect(200);
    await verifyAll(owner);
    await owner.post('/api/session/request-bill').send({}).expect(200);
    const bill = await buildPrintableBill(session.id);
    expect(bill.session.layout).toHaveLength(2);
    await extend([{ tableId: t2.id, seats: [4] }]).expect(409);
  });
  it('validates seats atomically and rejects duplicate retries', async () => {
    await extend([{ tableId: table.id, seats: [3] }, { tableId: 'missing', seats: [1] }], 2).expect(404);
    expect((await prisma.booking.findUnique({ where: { id: booking } })).seats).toEqual([1, 2]);
    await extend([{ tableId: table.id, seats: [7] }]).expect(400);
    await extend([{ tableId: table.id, seats: [3] }], 2).expect(400);
    await extend([{ tableId: table.id, seats: [3] }]).expect(200);
    await extend([{ tableId: table.id, seats: [3] }]).expect(409);
    await prisma.booking.update({ where: { id: booking }, data: { status: 'CLOSED' } });
    await extend([{ tableId: table.id, seats: [4] }]).expect(409);
  });
  it('allows only one party to acquire the same free seat concurrently', async () => {
    const other = (await seat(table.id, [4]).expect(201)).body.id;
    const results = await Promise.all([extend([{ tableId: table.id, seats: [3] }]), extend([{ tableId: table.id, seats: [3] }], 1, other)]);
    expect(results.map(r => r.status).sort()).toEqual([200, 409]);
  });
});

describe('configurable free item offers and paid sales', () => {
  it('saves Buy X Get Y, calculates complete groups and validates quantities', async () => {
    const { bestOffer } = await import('../src/services/offerService.js');
    const day = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
    const input = { name: 'Buy 2 get 3', kind: 'BOGO', percent: 0, buyQty: 2, freeQty: 3, active: true, startDate: day, endDate: day, weekdays: [0,1,2,3,4,5,6], allDay: true, startTime: '00:00', endTime: '23:59', scope: 'ITEMS', menuItemIds: [menu.id], categories: [] };
    const offer = (await post(managerToken, '/api/admin/offers', input).expect(201)).body.offer;
    expect(offer).toMatchObject({ buyQty: 2, freeQty: 3 });
    for (const [qty, free] of [[4,0], [5,3], [6,3], [10,6]]) expect(bestOffer([offer], menu, 100, qty).discount).toBe(free * 100);
    await addDraft({ menuItemId: menu.id, qty: 6 }).expect(201);
    const overview = (await request(app).get(`/api/staff/bookings/${booking}`).set(auth(waiterToken)).expect(200)).body;
    expect(overview.draft.items[0].offer).toMatchObject({ buyQty: 2, freeQty: 3, label: 'Buy 2 Get 3 free' });
    expect(overview.draft.items[0].discount).toBe(menu.price * 3);
    for (const invalid of [{ buyQty: 0 }, { freeQty: 1.5 }, { buyQty: 30, freeQty: 30 }]) await post(managerToken, '/api/admin/offers', { ...input, ...invalid }).expect(400);
  });
  it('Paid excludes abscond and reset sessions', async () => {
    const { session } = await openTab();
    const getPaid = () => request(app).get('/api/admin/sessions?status=PAID').set(auth(managerToken));
    expect((await getPaid().expect(200)).body.sessions).toHaveLength(0);
    await prisma.session.update({ where: { id: session.id }, data: { status: 'CLOSED', paymentMethod: 'ESCAPED', closedAt: new Date() } });
    expect((await getPaid().expect(200)).body.sessions).toHaveLength(0);
    await prisma.session.update({ where: { id: session.id }, data: { paymentMethod: null } });
    expect((await getPaid().expect(200)).body.sessions).toHaveLength(0);
    await prisma.session.update({ where: { id: session.id }, data: { paymentMethod: 'CASH', paidTotal: 0 } });
    expect((await getPaid().expect(200)).body.sessions.map(s => s.id)).toEqual([session.id]);
  });
});
