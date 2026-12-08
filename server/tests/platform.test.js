import { computeBill } from '../src/services/billService.js';
import { config } from '../src/config.js';
import http from 'node:http';
import { io as connect } from 'socket.io-client';
import { initSocket, publishStaff } from '../src/socket/index.js';
import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { createApp } from '../src/app.js';
import { platformDb, tenantDb } from '../src/db.js';
import { platformHost } from '../src/middleware/tenant.js';
import { tenantContext } from '../src/tenantContext.js';
import { signStaffToken } from '../src/middleware/requireStaff.js';

const app = createApp();
let cookie, barA, barB, admin, socketServer, httpServer;
const created = [];
const platform = (method, path) => request(app)[method](`/api/platform${path}`).set('Host', platformHost()).set('Cookie', cookie || '');
const barRequest = (bar, method, path, token) => {
  const req = request(app)[method](`/api${path}`).set('Host', bar.hostname);
  return token ? req.set('Authorization', `Bearer ${token}`) : req;
};
beforeAll(async () => {
  httpServer = http.createServer(app);
  socketServer = initSocket(httpServer);
  await new Promise(resolve => httpServer.listen(0, '127.0.0.1', resolve));
  admin = await platformDb.platformAdmin.create({ data: { username: `platform-test-${Date.now()}`, passwordHash: await bcrypt.hash('Test-admin-password-123!', 4) } });
  const response = await platform('post', '/login').send({ username: admin.username, password: 'Test-admin-password-123!' }).expect(200);
  cookie = response.headers['set-cookie'][0].split(';')[0];
});
afterAll(async () => {
  if (socketServer) await new Promise(resolve => socketServer.close(resolve));
  for (const bar of created) {
    await tenantDb(bar.schemaName).$disconnect();
    await platformDb.barAccessGrant.deleteMany({ where: { barId: bar.id } });
    await platformDb.bar.delete({ where: { id: bar.id } });
    await platformDb.$executeRawUnsafe(`DROP SCHEMA "${bar.schemaName}" CASCADE`);
  }
  if (admin) await platformDb.platformAdmin.delete({ where: { id: admin.id } });
  await platformDb.platformAdmin.deleteMany({ where: { username: { startsWith: 'platform-sub-' } } });
  await platformDb.$disconnect();
});
async function onboard(suffix) {
  const response = await platform('post', '/bars').send({ name: `Bar ${suffix}`, slug: `test-${suffix}-${Date.now()}`, logo: '', adminName: 'Owner', password: '4826' }).expect(201);
  const bar = await platformDb.bar.findUnique({ where: { id: response.body.bar.id } });
  created.push(bar);
  return bar;
}
describe('platform onboarding and host isolation', () => {
  it('preserves original payment settings without sharing them with new bars', () => {
    const originalUpi = config.upiId;
    const address = config.business.address;
    tenantContext.run({ bar: { schemaName: 'public', name: 'Original bar' } }, () => {
      expect(config.upiId).toBe(originalUpi);
      expect(config.business.address).toBe(address);
      expect(config.business.name).toBe('Original bar');
    });
    tenantContext.run({ bar: { schemaName: 'bar_111111111111111111111111', name: 'New bar' } }, () => {
      expect(config.upiId).toBe('');
      expect(computeBill([], 1).upiUri).toBeNull();
      expect(config.business.name).toBe('New bar');
      expect(config.business.address).toBe('');
    });
  });
  it('requires separate platform authentication and rejects unknown hosts', async () => {
    await request(app).get('/api/platform/bars').set('Host', platformHost()).expect(401);
    await request(app).get('/api/staff/tables').set('Host', platformHost()).expect(404);
    await request(app).get('/api/site').set('Host', 'unknown.invalid').expect(404);
    await request(app).get('/api/site').set('Host', platformHost()).expect(200).expect(r => expect(r.body.platform).toBe(true));
  });
  it('onboards bars with independent catalogues and PIN login', async () => {
    barA = await onboard('a'); barB = await onboard('b');
    await tenantDb(barA.schemaName).table.create({ data: { name: 'T1', seats: 4 } });
    expect(await tenantDb(barB.schemaName).table.count()).toBe(0);
    await tenantDb(barB.schemaName).table.create({ data: { name: 'T1', seats: 2 } });
    const session = (await barRequest(barA, 'post', '/staff/login').send({ name: 'Owner', pin: '4826' }).expect(200)).body;
    await barRequest(barB, 'get', '/admin/tables', session.token).expect(401);
    await barRequest(barA, 'get', '/admin/tables', session.token).expect(200).expect(r => expect(r.body.tables[0].seats).toBe(4));
    await barRequest(barA, 'get', '/site').expect(200).expect(r => expect(r.body.name).toBe(barA.name));
  });
  it('requires exactly four numeric digits for the bar admin PIN', async () => {
    for (const password of ['123', '12345', 'abcd', 'Long-password-123!']) {
      await platform('post', '/bars').send({ name: 'Invalid PIN', slug: 'invalid-pin-test', logo: '', adminName: 'Owner', password }).expect(400);
    }
    const token = (await barRequest(barB, 'post', '/staff/login').send({ name: 'Owner', pin: '4826' }).expect(200)).body.token;
    await barRequest(barB, 'post', '/staff/change-pin', token).send({ currentPin: '4826', newPin: '5937' }).expect(200);
    await barRequest(barB, 'post', '/staff/login').send({ name: 'Owner', pin: '5937' }).expect(200);
    await barRequest(barB, 'post', '/staff/login').send({ name: 'Owner', pin: '4826' }).expect(401);
  });
  it('uses a single-use, host-bound Access grant and skips delegated audit logs only', async () => {
    const url = (await platform('post', `/bars/${barA.id}/access`).send({}).expect(200)).body.url;
    const token = new URL(url).hash.slice(1);
    await barRequest(barB, 'post', '/staff/platform-access').send({ token }).expect(401);
    const results = await Promise.all([1,2].map(() => barRequest(barA, 'post', '/staff/platform-access').send({ token })));
    expect(results.map(r => r.status).sort()).toEqual([200,401]);
    const delegated = results.find(r => r.status === 200).body.token;
    const before = await tenantDb(barA.schemaName).auditLog.count();
    await barRequest(barA, 'post', '/admin/tables', delegated).send({ name: 'T2', seats: 4 }).expect(201);
    expect(await tenantDb(barA.schemaName).auditLog.count()).toBe(before);
    const owner = (await barRequest(barA, 'post', '/staff/login').send({ name: 'Owner', pin: '4826' }).expect(200)).body.token;
    await barRequest(barA, 'post', '/admin/tables', owner).send({ name: 'T3', seats: 4 }).expect(201);
    expect(await tenantDb(barA.schemaName).auditLog.count()).toBeGreaterThan(before);
  });
  it('rejects expired links and disabling a bar revokes existing access', async () => {
    const staff = await tenantDb(barA.schemaName).staff.findUnique({ where: { id: barA.managerId } });
    const token = tenantContext.run({ bar: barA }, () => signStaffToken(staff));
    const link = new URL((await platform('post', `/bars/${barA.id}/access`).send({}).expect(200)).body.url).hash.slice(1);
    await platformDb.barAccessGrant.updateMany({ where: { barId: barA.id }, data: { expiresAt: new Date(0) } });
    await barRequest(barA, 'post', '/staff/platform-access').send({ token: link }).expect(401);
    await platform('patch', `/bars/${barA.id}`).send({ enabled: false }).expect(200);
    await barRequest(barA, 'get', '/admin/tables', token).expect(403);
    await platform('post', `/bars/${barA.id}/access`).send({}).expect(403);
    await platform('patch', `/bars/${barA.id}`).send({ enabled: true }).expect(200);
    await barRequest(barA, 'get', '/admin/tables', token).expect(401);
  });
  it('isolates live socket rooms and disconnects a disabled bar', async () => {
    const freshA = await platformDb.bar.findUnique({ where: { id: barA.id } });
    const tokens = await Promise.all([freshA, barB].map(async bar => {
      const staff = await tenantDb(bar.schemaName).staff.findUnique({ where: { id: bar.managerId } });
      return tenantContext.run({ bar }, () => signStaffToken(staff));
    }));
    const clients = [];
    const create = (bar, token) => {
      const client = connect(`http://127.0.0.1:${httpServer.address().port}`, { transports: ['websocket'], extraHeaders: { Host: bar.hostname }, auth: { token }, reconnection: false, forceNew: true });
      clients.push(client); return client;
    };
    const connected = client => new Promise((resolve, reject) => { client.once('connect', resolve); client.once('connect_error', reject); });
    try {
      const a = create(freshA, tokens[0]); const b = create(barB, tokens[1]);
      await Promise.all([connected(a), connected(b)]);
      const wrong = create(barB, tokens[0]);
      await new Promise(resolve => wrong.once('connect_error', resolve));
      let bUpdates = 0;
      b.on('tables:update', () => bUpdates++);
      const updated = new Promise(resolve => a.once('tables:update', resolve));
      tenantContext.run({ bar: freshA }, publishStaff);
      await updated;
      await new Promise(resolve => setTimeout(resolve, 50));
      expect(bUpdates).toBe(0);
      const disconnected = new Promise(resolve => a.once('disconnect', resolve));
      await platform('patch', `/bars/${barA.id}`).send({ enabled: false }).expect(200);
      await disconnected;
      expect(b.connected).toBe(true);
    } finally { clients.forEach(c => c.disconnect()); }
  });

  it('stores owner contact details, resets bar admin PIN, and manages superadmin accounts', async () => {
    await platform('patch', `/bars/${barB.id}`).send({
      ownerPhone: '+91 98765 43210',
      ownerEmail: 'owner@barb.test',
      city: 'Chennai',
    }).expect(200).expect(r => {
      expect(r.body.bar.ownerPhone).toBe('+91 98765 43210');
      expect(r.body.bar.ownerEmail).toBe('owner@barb.test');
      expect(r.body.bar.city).toBe('Chennai');
    });

    await platform('post', `/bars/${barB.id}/reset-pin`).send({ pin: '7391' }).expect(200);
    await barRequest(barB, 'post', '/staff/login').send({ name: 'Owner', pin: '5937' }).expect(401);
    await barRequest(barB, 'post', '/staff/login').send({ name: 'Owner', pin: '7391' }).expect(200);

    const subUsername = `platform-sub-${Date.now()}`;
    const createdSub = (await platform('post', '/admins').send({
      username: subUsername,
      password: 'Sub-admin-password-123!',
    }).expect(201)).body.admin;

    await platform('get', '/admins').expect(200).expect(r => {
      expect(r.body.admins.some(a => a.id === createdSub.id)).toBe(true);
    });

    await platform('patch', `/admins/${admin.id}`).send({ active: false }).expect(400);
    await platform('patch', `/admins/${createdSub.id}`).send({ active: false }).expect(200)
      .expect(r => expect(r.body.admin.active).toBe(false));

    const pwRes = await platform('post', '/change-password').send({
      currentPassword: 'Test-admin-password-123!',
      newPassword: 'Updated-admin-password-456!',
    }).expect(200);
    cookie = pwRes.headers['set-cookie'][0].split(';')[0];
    await platform('get', '/me').expect(200);
  });

});
