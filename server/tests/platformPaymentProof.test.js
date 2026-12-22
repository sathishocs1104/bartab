import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { createApp } from '../src/app.js';
import { platformDb, tenantDb } from '../src/db.js';
import { platformHost } from '../src/middleware/tenant.js';

const app = createApp();
let cookie;
let admin;
const created = [];

const platform = (method, path) =>
  request(app)[method](`/api/platform${path}`).set('Host', platformHost()).set('Cookie', cookie || '');

const barRequest = (bar, method, path, token) => {
  const req = request(app)[method](`/api${path}`).set('Host', bar.hostname);
  return token ? req.set('Authorization', `Bearer ${token}`) : req;
};

beforeAll(async () => {
  admin = await platformDb.platformAdmin.create({
    data: {
      username: `platform-pay-test-${Date.now()}`,
      passwordHash: await bcrypt.hash('Test-admin-password-123!', 4),
    },
  });
  const response = await platform('post', '/login')
    .send({ username: admin.username, password: 'Test-admin-password-123!' })
    .expect(200);
  cookie = response.headers['set-cookie'][0].split(';')[0];
});

afterAll(async () => {
  for (const bar of created) {
    await tenantDb(bar.schemaName).$disconnect();
    await platformDb.platformPayment.deleteMany({ where: { barId: bar.id } });
    await platformDb.barAccessGrant.deleteMany({ where: { barId: bar.id } });
    await platformDb.bar.delete({ where: { id: bar.id } });
    await platformDb.$executeRawUnsafe(`DROP SCHEMA "${bar.schemaName}" CASCADE`);
  }
  if (admin) await platformDb.platformAdmin.delete({ where: { id: admin.id } });
  await platformDb.$disconnect();
});

async function onboard(suffix) {
  const response = await platform('post', '/bars')
    .send({ name: `PayBar ${suffix}`, slug: `paytest-${suffix}-${Date.now()}`, logo: '', adminName: 'Owner', password: '4826' })
    .expect(201);
  const bar = await platformDb.bar.findUnique({ where: { id: response.body.bar.id } });
  created.push(bar);
  // Activate 1-month Free Trial on this bar (same as Portal's "Activate Free Trial")
  await platform('patch', `/bars/${bar.id}`)
    .send({ paymentEnabled: false, freeUntil: '2027-01-21', planNote: '1 month free trial' })
    .expect(200);
  const login = await barRequest(bar, 'post', '/staff/login').send({ name: 'Owner', pin: '4826' }).expect(200);
  return { bar, token: login.body.token };
}

describe('platform payment proof submission & approval', () => {
  it('allows free trial bars without breaking free trial on submit/reject, and transitions cleanly on approve', async () => {
    const { bar, token } = await onboard('trial');

    // Newly onboarded bar starts on active Free Trial
    const initial = await barRequest(bar, 'get', '/admin/platform-payment', token).expect(200);
    expect(initial.body.plan.status).toBe('FREE_TRIAL');
    expect(initial.body.plan.isFreeActive).toBe(true);

    // Submitting a UTR payment records PENDING without breaking Free Trial
    const submit1 = await barRequest(bar, 'post', '/admin/platform-payment', token)
      .send({
        amount: 199900,
        method: 'GPAY',
        paidAt: '2026-12-21',
        reference: 'UTR1234567890',
        note: 'Early renewal',
      })
      .expect(201);
    expect(submit1.body.payment.status).toBe('PENDING');

    // Duplicate UTR is rejected with 409
    await barRequest(bar, 'post', '/admin/platform-payment', token)
      .send({
        amount: 199900,
        method: 'GPAY',
        paidAt: '2026-12-21',
        reference: 'utr1234567890',
      })
      .expect(409);

    // Free Trial status is still active and unbroken
    const afterSubmit = await barRequest(bar, 'get', '/admin/platform-payment', token).expect(200);
    expect(afterSubmit.body.plan.status).toBe('FREE_TRIAL');
    expect(afterSubmit.body.plan.isFreeActive).toBe(true);
    expect(afterSubmit.body.payments).toHaveLength(1);
    expect(afterSubmit.body.payments[0].status).toBe('PENDING');

    // Superadmin sees it in pending queue
    const pendingList = await platform('get', '/payments/pending').expect(200);
    expect(pendingList.body.payments.some((p) => p.id === submit1.body.payment.id)).toBe(true);

    // Superadmin rejects -> Free Trial still intact!
    const rejected = await platform('patch', `/bars/${bar.id}/payments/${submit1.body.payment.id}`)
      .send({ action: 'REJECT', rejectionReason: 'UTR not received yet' })
      .expect(200);
    expect(rejected.body.payment.status).toBe('REJECTED');
    expect(rejected.body.bar.billingStatus.status).toBe('FREE_TRIAL');
    expect(rejected.body.bar.billingStatus.isFreeActive).toBe(true);

    // Bar can re-submit a valid UTR
    const submit2 = await barRequest(bar, 'post', '/admin/platform-payment', token)
      .send({
        amount: 199900,
        method: 'BANK_TRANSFER',
        paidAt: '2026-12-21',
        reference: 'NEFT99887766',
      })
      .expect(201);

    // Superadmin approves -> transitions bar to ACTIVE paid plan with nextDueDate
    const approved = await platform('patch', `/bars/${bar.id}/payments/${submit2.body.payment.id}`)
      .send({ action: 'APPROVE', nextDueDate: '2027-01-21' })
      .expect(200);
    expect(approved.body.payment.status).toBe('APPROVED');
    expect(approved.body.bar.billingStatus.status).toBe('ACTIVE');
    expect(approved.body.bar.billingStatus.isFreeActive).toBe(false);

    // Bar sees approved payment in history
    const finalState = await barRequest(bar, 'get', '/admin/platform-payment', token).expect(200);
    expect(finalState.body.plan.status).toBe('ACTIVE');
    expect(finalState.body.payments.find((p) => p.id === submit2.body.payment.id).status).toBe('APPROVED');
  });
});
