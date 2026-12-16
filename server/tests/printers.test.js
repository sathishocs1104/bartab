import net from 'node:net';
import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { createApp } from '../src/app.js';
import { prisma, platformDb, tenantDb } from '../src/db.js';
import { platformHost } from '../src/middleware/tenant.js';
import { migrateLegacyPrinterIfNeeded } from '../src/services/printerService.js';

const app = createApp();
let waiterToken;
let managerToken;
let table;
let menu;

const auth = (t) => ({ Authorization: `Bearer ${t}` });

function startMockPrinterServer() {
  const received = [];
  const server = net.createServer((socket) => {
    const chunks = [];
    socket.on('data', (d) => chunks.push(d));
    socket.on('end', () => received.push(Buffer.concat(chunks)));
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({
        port,
        received,
        close: () => new Promise((r) => server.close(r)),
      });
    });
  });
}

async function getUnusedLocalPort() {
  const srv = net.createServer();
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const { port } = srv.address();
  await new Promise((r) => srv.close(r));
  return port;
}

describe('multi-printer management and printing', () => {
  beforeEach(async () => {
    await prisma.printer.deleteMany();
    await prisma.billingSettings.deleteMany();
    await prisma.auditLog.deleteMany();
    await prisma.orderItem.deleteMany();
    await prisma.round.deleteMany();
    await prisma.member.deleteMany();
    await prisma.session.deleteMany();
    await prisma.booking.deleteMany();
    await prisma.table.deleteMany();
    await prisma.menuItem.deleteMany();
    await prisma.staff.deleteMany();

    table = await prisma.table.create({ data: { name: 'T1', seats: 4 } });
    menu = await prisma.menuItem.create({ data: { name: 'Craft Lager', price: 30000, category: 'Beer' } });
    const pinHash = await bcrypt.hash('4826', 4);
    await prisma.staff.create({ data: { name: 'Waiter1', role: 'WAITER', pinHash } });
    await prisma.staff.create({ data: { name: 'Manager1', role: 'MANAGER', pinHash } });

    waiterToken = (await request(app).post('/api/staff/login').send({ name: 'Waiter1', pin: '4826' })).body.token;
    managerToken = (await request(app).post('/api/staff/login').send({ name: 'Manager1', pin: '4826' })).body.token;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('migrates legacy single printer from BillingSettings idempotently as Billing Printer', async () => {
    await prisma.billingSettings.create({
      data: {
        id: 'default',
        printerIp: '192.168.1.206',
        printerPort: 9100,
        printerWidth: 58,
      },
    });

    const first = await migrateLegacyPrinterIfNeeded(prisma);
    const second = await migrateLegacyPrinterIfNeeded(prisma);
    expect(first).toBe(true);
    expect(second).toBe(false);

    const res = await request(app).get('/api/printers').set(auth(managerToken)).expect(200);
    expect(res.body.success).toBe(true);
    expect(res.body.printers).toHaveLength(1);
    expect(res.body.printers[0]).toMatchObject({
      name: 'Billing Printer',
      ipAddress: '192.168.1.206',
      port: 9100,
      paperWidth: 58,
      isActive: true,
    });
  });

  it('validates IPv4, local network range, port range, and prevents duplicate IP+port', async () => {
    // Public IP rejected
    await request(app)
      .post('/api/printers')
      .set(auth(managerToken))
      .send({ name: 'Bad Printer', ipAddress: '8.8.8.8', port: 9100, paperWidth: 80 })
      .expect(400);

    // Invalid IPv4 rejected
    await request(app)
      .post('/api/printers')
      .set(auth(managerToken))
      .send({ name: 'Bad IP', ipAddress: '999.168.1.1', port: 9100, paperWidth: 80 })
      .expect(400);

    // Invalid port rejected
    await request(app)
      .post('/api/printers')
      .set(auth(managerToken))
      .send({ name: 'Bad Port', ipAddress: '192.168.1.204', port: 70000, paperWidth: 80 })
      .expect(400);

    // Valid creation
    const created = await request(app)
      .post('/api/printers')
      .set(auth(managerToken))
      .send({ name: 'Kitchen Printer', ipAddress: '192.168.1.204', port: 9100, paperWidth: 80 })
      .expect(201);
    expect(created.body.printer).toMatchObject({
      name: 'Kitchen Printer',
      ipAddress: '192.168.1.204',
      port: 9100,
      paperWidth: 80,
      isActive: true,
    });

    // Duplicate IP + port rejected with 409
    await request(app)
      .post('/api/printers')
      .set(auth(managerToken))
      .send({ name: 'Kitchen Dup', ipAddress: '192.168.1.204', port: 9100, paperWidth: 58 })
      .expect(409);

    // Same IP with different port allowed
    await request(app)
      .post('/api/printers')
      .set(auth(managerToken))
      .send({ name: 'Kitchen Alt', ipAddress: '192.168.1.204', port: 9101, paperWidth: 58 })
      .expect(201);
  });

  it('allows manager CRUD and restricts waiter to active printers read-only', async () => {
    const p1 = (
      await request(app)
        .post('/api/printers')
        .set(auth(managerToken))
        .send({ name: 'Kitchen Printer', ipAddress: '192.168.1.204', port: 9100, paperWidth: 80 })
        .expect(201)
    ).body.printer;

    const p2 = (
      await request(app)
        .post('/api/printers')
        .set(auth(managerToken))
        .send({ name: 'Bar Printer', ipAddress: '192.168.1.205', port: 9100, paperWidth: 80, isActive: false })
        .expect(201)
    ).body.printer;

    // Waiter cannot mutate
    await request(app)
      .post('/api/printers')
      .set(auth(waiterToken))
      .send({ name: 'Rogue', ipAddress: '192.168.1.206', port: 9100, paperWidth: 58 })
      .expect(403);
    await request(app).put(`/api/printers/${p1.id}`).set(auth(waiterToken)).send({ name: 'X' }).expect(403);
    await request(app).delete(`/api/printers/${p1.id}`).set(auth(waiterToken)).expect(403);
    await request(app).post(`/api/printers/${p1.id}/test`).set(auth(waiterToken)).expect(403);

    // Waiter sees only active printers
    const waiterList = await request(app).get('/api/printers').set(auth(waiterToken)).expect(200);
    expect(waiterList.body.printers).toHaveLength(1);
    expect(waiterList.body.printers[0].id).toBe(p1.id);

    // Manager sees all printers
    const mgrList = await request(app).get('/api/printers').set(auth(managerToken)).expect(200);
    expect(mgrList.body.printers).toHaveLength(2);

    // Edit printer
    const updated = await request(app)
      .put(`/api/printers/${p2.id}`)
      .set(auth(managerToken))
      .send({ name: 'Bar Counter', paperWidth: 58, isActive: true })
      .expect(200);
    expect(updated.body.printer).toMatchObject({ name: 'Bar Counter', paperWidth: 58, isActive: true });

    // Delete printer
    await request(app).delete(`/api/printers/${p1.id}`).set(auth(managerToken)).expect(200);
    const afterDelete = await request(app).get('/api/printers').set(auth(managerToken)).expect(200);
    expect(afterDelete.body.printers).toHaveLength(1);
    expect(afterDelete.body.printers[0].id).toBe(p2.id);
  });

  it('test prints a single printer and prints a bill to multiple printers independently (partial failure)', async () => {
    const onlineMock = await startMockPrinterServer();
    const offlinePort = await getUnusedLocalPort();

    try {
      const pOnline = (
        await request(app)
          .post('/api/printers')
          .set(auth(managerToken))
          .send({ name: 'Kitchen Printer', ipAddress: '127.0.0.1', port: onlineMock.port, paperWidth: 80 })
          .expect(201)
      ).body.printer;

      const pOffline = (
        await request(app)
          .post('/api/printers')
          .set(auth(managerToken))
          .send({ name: 'Billing Printer', ipAddress: '127.0.0.1', port: offlinePort, paperWidth: 58 })
          .expect(201)
      ).body.printer;

      // Test print individual printer
      const testRes = await request(app).post(`/api/printers/${pOnline.id}/test`).set(auth(managerToken)).expect(200);
      expect(testRes.body.success).toBe(true);
      await new Promise((r) => setTimeout(r, 25));
      expect(onlineMock.received).toHaveLength(1);
      expect(onlineMock.received[0].toString('utf8')).toContain('PRINTER CONNECTED');

      // Create booking + session + confirmed item + bill
      const bookingRes = await request(app)
        .post(`/api/staff/tables/${table.id}/bookings`)
        .set(auth(waiterToken))
        .send({ seats: [1], customerPhone: '9876543210' })
        .expect(201);
      const staffRecord = await prisma.staff.findFirst({ where: { role: 'WAITER' } });
      const session = await prisma.session.create({
        data: {
          tableId: table.id,
          bookingId: bookingRes.body.id,
          ownerDeviceId: 'dev-1',
          status: 'BILLING',
          billingGeneratedAt: new Date(),
        },
      });
      await prisma.orderItem.create({
        data: {
          sessionId: session.id,
          menuItemId: menu.id,
          nameSnapshot: menu.name,
          priceSnapshot: menu.price,
          qty: 2,
          addedByStaffId: staffRecord.id,
          status: 'CONFIRMED',
        },
      });

      const billBefore = (await request(app).get(`/api/staff/sessions/${session.id}/bill`).set(auth(waiterToken)).expect(200)).body;

      // Print to both online and offline printer
      const printRes = await request(app)
        .post(`/api/staff/sessions/${session.id}/print`)
        .set(auth(waiterToken))
        .send({ printerIds: [pOnline.id, pOffline.id] })
        .expect(200);

      expect(printRes.body.success).toBe(true);
      expect(printRes.body.ok).toBe(true);
      expect(printRes.body.results).toHaveLength(2);
      expect(printRes.body.results[0]).toMatchObject({ printerId: pOnline.id, ok: true, status: 'sent' });
      expect(printRes.body.results[1]).toMatchObject({ printerId: pOffline.id, ok: false, status: 'failed' });

      // Online printer received the receipt with exact billNo and total unchanged
      await new Promise((r) => setTimeout(r, 25));
      expect(onlineMock.received).toHaveLength(2);
      const receiptText = onlineMock.received[1].toString('utf8');
      expect(receiptText).toContain(billBefore.billNo);
      expect(receiptText).toContain('600.00');

      // Bill calculations and billNo remain unchanged
      const billAfter = (await request(app).get(`/api/staff/sessions/${session.id}/bill`).set(auth(waiterToken)).expect(200)).body;
      expect(billAfter.billNo).toBe(billBefore.billNo);
      expect(billAfter.total).toBe(billBefore.total);
      expect(billAfter.subtotal).toBe(billBefore.subtotal);
    } finally {
      await onlineMock.close();
    }
  });

  it('isolates printer configurations between tenant bars', async () => {
    const admin = await platformDb.platformAdmin.create({
      data: { username: `printer-iso-${Date.now()}`, passwordHash: await bcrypt.hash('Test-admin-password-123!', 4) },
    });
    const loginRes = await request(app)
      .post('/api/platform/login')
      .set('Host', platformHost())
      .send({ username: admin.username, password: 'Test-admin-password-123!' })
      .expect(200);
    const cookie = loginRes.headers['set-cookie'][0].split(';')[0];

    const createdBars = [];
    try {
      const barARes = await request(app)
        .post('/api/platform/bars')
        .set('Host', platformHost())
        .set('Cookie', cookie)
        .send({ name: 'Bar Alpha', slug: `alpha-${Date.now()}`, logo: '', adminName: 'OwnerA', password: '4826' })
        .expect(201);
      const barA = await platformDb.bar.findUnique({ where: { id: barARes.body.bar.id } });
      createdBars.push(barA);

      const barBRes = await request(app)
        .post('/api/platform/bars')
        .set('Host', platformHost())
        .set('Cookie', cookie)
        .send({ name: 'Bar Beta', slug: `beta-${Date.now()}`, logo: '', adminName: 'OwnerB', password: '4826' })
        .expect(201);
      const barB = await platformDb.bar.findUnique({ where: { id: barBRes.body.bar.id } });
      createdBars.push(barB);

      const tokA = (
        await request(app).post('/api/staff/login').set('Host', barA.hostname).send({ name: 'OwnerA', pin: '4826' }).expect(200)
      ).body.token;
      const tokB = (
        await request(app).post('/api/staff/login').set('Host', barB.hostname).send({ name: 'OwnerB', pin: '4826' }).expect(200)
      ).body.token;

      await request(app)
        .post('/api/printers')
        .set('Host', barA.hostname)
        .set(auth(tokA))
        .send({ name: 'Alpha Kitchen', ipAddress: '192.168.1.204', port: 9100, paperWidth: 80 })
        .expect(201);

      const listB = await request(app).get('/api/printers').set('Host', barB.hostname).set(auth(tokB)).expect(200);
      expect(listB.body.printers).toHaveLength(0);
    } finally {
      for (const bar of createdBars) {
        await tenantDb(bar.schemaName).$disconnect();
        await platformDb.barAccessGrant.deleteMany({ where: { barId: bar.id } });
        await platformDb.bar.delete({ where: { id: bar.id } });
        await platformDb.$executeRawUnsafe(`DROP SCHEMA "${bar.schemaName}" CASCADE`);
      }
      await platformDb.platformAdmin.delete({ where: { id: admin.id } });
      await platformDb.$disconnect();
    }
  });
});
