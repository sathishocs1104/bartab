import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { platformDb } from '../db.js';
import { config } from '../config.js';
import { currentTenant } from '../tenantContext.js';
import { asyncHandler, HttpError } from '../errors.js';
import { hashToken, onboardBar, publicAdmin, publicBar, resetBarAdminPin } from '../services/platformService.js';
import { computeBarBillingStatus } from '../services/billingStatus.js';
import { disconnectBar, disconnectPlatformAdmin } from '../socket/index.js';

const router = Router();
const cookie = 'bareasy_platform';
const cookieOptions = { httpOnly: true, secure: config.cookieSecure, sameSite: 'strict', path: '/api/platform', maxAge: 8 * 3600000 };
const attempts = new Map();

const platformPassword = z.string().min(16, 'Password must be at least 16 characters').max(128)
  .refine(v => Buffer.byteLength(v, 'utf8') <= 72, 'Password must be at most 72 UTF-8 bytes');

const signPlatformToken = (admin) =>
  jwt.sign({ typ: 'platform', version: admin.tokenVersion }, config.jwtSecret, { subject: admin.id, expiresIn: '8h' });

router.use((req, res, next) => {
  if (req.headers.origin && req.headers.origin !== `${config.prod ? 'https' : req.protocol}://${req.headers.host}`) return next(new HttpError(403, 'Origin not allowed'));
  res.set('Cache-Control', 'no-store');
  next(currentTenant()?.platform ? undefined : new HttpError(404, 'Not found'));
});

router.post('/login', asyncHandler(async (req, res) => {
  const { username, password } = z.object({ username: z.string().trim().min(1).max(80), password: z.string().min(1).max(128) }).strict().parse(req.body);
  const now = Date.now();
  for (const [key, value] of attempts) if (value.until < now) attempts.delete(key);
  const attempt = attempts.get(req.ip) || { count: 0, until: now + 15 * 60000 };
  if (++attempt.count > 10) throw new HttpError(429, 'Too many attempts. Try again in 15 minutes.');
  attempts.set(req.ip, attempt);
  const admin = await platformDb.platformAdmin.findUnique({ where: { username } });
  if (!admin?.active || !(await bcrypt.compare(password, admin.passwordHash))) throw new HttpError(401, 'Incorrect username or password');
  attempts.delete(req.ip);
  const token = signPlatformToken(admin);
  res.cookie(cookie, token, cookieOptions).json({ id: admin.id, username: admin.username });
}));

router.use(asyncHandler(async (req, _res, next) => {
  try {
    const payload = jwt.verify(req.cookies[cookie] || '', config.jwtSecret);
    if (payload.typ !== 'platform') throw new Error();
    const admin = await platformDb.platformAdmin.findUnique({ where: { id: payload.sub } });
    if (!admin?.active || admin.tokenVersion !== payload.version) throw new Error();
    req.platformAdmin = admin;
  } catch { throw new HttpError(401, 'Superadmin login required'); }
  next();
}));

router.get('/me', (req, res) => res.json({ id: req.platformAdmin.id, username: req.platformAdmin.username }));

router.post('/logout', asyncHandler(async (req, res) => {
  await platformDb.platformAdmin.update({ where: { id: req.platformAdmin.id }, data: { tokenVersion: { increment: 1 } } });
  disconnectPlatformAdmin(req.platformAdmin.id);
  res.clearCookie(cookie, { ...cookieOptions, maxAge: undefined }).json({ ok: true });
}));

router.post('/change-password', asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = z.object({
    currentPassword: z.string().min(1).max(128),
    newPassword: platformPassword,
  }).strict().parse(req.body);
  if (!(await bcrypt.compare(currentPassword, req.platformAdmin.passwordHash))) {
    throw new HttpError(401, 'Current password is incorrect');
  }
  const passwordHash = await bcrypt.hash(newPassword, 12);
  const updated = await platformDb.platformAdmin.update({
    where: { id: req.platformAdmin.id },
    data: { passwordHash, tokenVersion: { increment: 1 } },
  });
  const token = signPlatformToken(updated);
  res.cookie(cookie, token, cookieOptions).json({ ok: true });
}));

router.get('/admins', asyncHandler(async (_req, res) => {
  const admins = await platformDb.platformAdmin.findMany({ orderBy: { createdAt: 'asc' } });
  res.json({ admins: admins.map(publicAdmin) });
}));

router.post('/admins', asyncHandler(async (req, res) => {
  const { username, password } = z.object({
    username: z.string().trim().min(1).max(80),
    password: platformPassword,
  }).strict().parse(req.body);
  if (await platformDb.platformAdmin.findUnique({ where: { username } })) {
    throw new HttpError(409, 'This username is already taken');
  }
  const passwordHash = await bcrypt.hash(password, 12);
  const created = await platformDb.platformAdmin.create({ data: { username, passwordHash } });
  res.status(201).json({ admin: publicAdmin(created) });
}));

router.patch('/admins/:id', asyncHandler(async (req, res) => {
  const body = z.object({
    active: z.boolean().optional(),
    password: platformPassword.optional(),
  }).strict().parse(req.body);
  if (req.params.id === req.platformAdmin.id && body.active === false) {
    throw new HttpError(400, 'You cannot disable your own account');
  }
  const data = {};
  if (body.active !== undefined) data.active = body.active;
  if (body.password !== undefined) data.passwordHash = await bcrypt.hash(body.password, 12);
  if (body.active === false || body.password !== undefined) data.tokenVersion = { increment: 1 };
  const updated = await platformDb.platformAdmin.update({ where: { id: req.params.id }, data });
  if (body.active === false || body.password !== undefined) disconnectPlatformAdmin(updated.id);
  res.json({ admin: publicAdmin(updated) });
}));

router.get('/bars', asyncHandler(async (_req, res) => {
  const rows = await platformDb.bar.findMany({
    orderBy: { createdAt: 'desc' },
    include: {
      payments: { where: { status: 'APPROVED' }, orderBy: { paidAt: 'desc' }, take: 1 },
      _count: { select: { payments: { where: { status: 'PENDING' } } } },
    },
  });
  res.json({
    bars: rows.map(({ payments, _count, ...bar }) => ({
      ...publicBar(bar),
      billingStatus: computeBarBillingStatus(bar),
      lastPayment: payments[0] || null,
      pendingPaymentsCount: _count?.payments || 0,
    })),
  });
}));

const logo = z.string().max(400000).refine(value => value === '' || /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value), 'Use a PNG, JPEG or WebP logo under 250 KB');
const optionalPhone = z.string().trim().max(30).optional();
const optionalEmail = z.string().trim().max(120).refine(v => v === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Enter a valid email address').optional();
const optionalCity = z.string().trim().max(80).optional();
const optionalFreeUntil = z.union([z.string().datetime(), z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.literal(''), z.null()])
  .optional()
  .transform((v) => {
    if (v === undefined) return undefined;
    if (v === null || v === '') return null;
    const d = /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T23:59:59.999+05:30`) : new Date(v);
    if (Number.isNaN(d.getTime())) throw new HttpError(400, 'Invalid free-until date');
    return d;
  });

router.post('/bars', asyncHandler(async (req, res) => {
  const body = z.object({
    name: z.string().trim().min(1).max(80),
    slug: z.string().regex(/^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/).refine(v => !['sass', 'saas', 'www', 'api', 'admin', 'original-bar'].includes(v), 'Choose another address'),
    logo,
    adminName: z.string().trim().min(1).max(40),
    password: z.string().regex(/^\d{4}$/, 'Enter a 4-digit PIN'),
    ownerPhone: optionalPhone,
    ownerEmail: optionalEmail,
    city: optionalCity,
    paymentEnabled: z.boolean().optional(),
    freeUntil: optionalFreeUntil,
    nextDueDate: optionalFreeUntil,
    planNote: z.string().trim().max(160).optional(),
  }).strict().parse(req.body);
  const created = await onboardBar(body);
  res.status(201).json({ bar: { ...publicBar(created), billingStatus: computeBarBillingStatus(created), lastPayment: null } });
}));

router.patch('/bars/:id', asyncHandler(async (req, res) => {
  const body = z.object({
    enabled: z.boolean().optional(),
    name: z.string().trim().min(1).max(80).optional(),
    logo: logo.optional(),
    ownerPhone: optionalPhone,
    ownerEmail: optionalEmail,
    city: optionalCity,
    paymentEnabled: z.boolean().optional(),
    freeUntil: optionalFreeUntil,
    nextDueDate: optionalFreeUntil,
    planNote: z.string().trim().max(160).optional(),
  }).strict().parse(req.body);
  const bar = await platformDb.bar.update({
    where: { id: req.params.id },
    data: { ...body, ...(body.enabled !== undefined && { accessVersion: { increment: 1 } }) },
  });
  if (body.enabled !== undefined) disconnectBar(bar.id);
  res.json({ bar: { ...publicBar(bar), billingStatus: computeBarBillingStatus(bar) } });
}));

router.post('/bars/:id/reset-pin', asyncHandler(async (req, res) => {
  const { pin } = z.object({ pin: z.string().regex(/^\d{4}$/, 'Enter a 4-digit PIN') }).strict().parse(req.body);
  await resetBarAdminPin(req.params.id, pin);
  res.json({ ok: true });
}));

router.post('/bars/:id/access', asyncHandler(async (req, res) => {
  const bar = await platformDb.bar.findUnique({ where: { id: req.params.id } });
  if (!bar?.enabled) throw new HttpError(403, 'Bar is disabled or unavailable');
  const token = crypto.randomBytes(32).toString('base64url');
  await platformDb.barAccessGrant.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  await platformDb.barAccessGrant.create({ data: { tokenHash: hashToken(token), barId: bar.id, adminId: req.platformAdmin.id, adminVersion: req.platformAdmin.tokenVersion, accessVersion: bar.accessVersion, expiresAt: new Date(Date.now() + 60000) } });
  const devPort = process.env.BAR_DEV_PORT || ((bar.hostname === 'localhost' || bar.hostname.endsWith('.localhost')) ? 5173 : '');
  const origin = !config.prod && devPort ? `http://${bar.hostname}:${Number(devPort)}` : `https://${bar.hostname}`;
  res.json({ url: `${origin}/platform-access#${token}` });
}));

// SaaS common payment settings (Bank Accounts & UPI IDs)
const bankAccountBody = z.object({
  accountHolder: z.string().trim().min(1).max(120),
  bankName: z.string().trim().min(1).max(120),
  accountNumber: z.string().trim().min(4).max(40),
  ifsc: z.string().trim().min(4).max(20).transform((v) => v.toUpperCase()),
  branch: z.string().trim().max(120).optional().default(''),
  accountType: z.enum(['Current', 'Savings']).optional().default('Current'),
  active: z.boolean().optional().default(true),
}).strict();

const upiBody = z.object({
  label: z.string().trim().max(80).optional().default(''),
  upiId: z.string().trim().min(3).max(120).refine((v) => v.includes('@') && !/\s/.test(v), 'Enter a valid UPI ID (e.g. name@bank)'),
  payeeName: z.string().trim().max(120).optional().default(''),
  active: z.boolean().optional().default(true),
}).strict();

const planBody = z.object({
  name: z.string().trim().min(1).max(60),
  interval: z.enum(['MONTHLY', 'YEARLY']),
  pricePaise: z.number().int().min(100).max(100_000_000),
  gstRate: z.number().min(0).max(50).optional().default(18),
  highlight: z.string().trim().max(40).optional().default(''),
  active: z.boolean().optional().default(true),
  sortOrder: z.number().int().min(0).max(1000).optional().default(0),
}).strict();

router.get('/payment-settings', asyncHandler(async (_req, res) => {
  const [bankAccounts, upiIds, plans] = await Promise.all([
    platformDb.platformBankAccount.findMany({ orderBy: { createdAt: 'desc' } }),
    platformDb.platformUpiId.findMany({ orderBy: { createdAt: 'desc' } }),
    platformDb.platformSubscriptionPlan.findMany({ orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] }),
  ]);
  res.json({ bankAccounts, upiIds, plans });
}));

router.post('/payment-settings/banks', asyncHandler(async (req, res) => {
  const data = bankAccountBody.parse(req.body);
  const bankAccount = await platformDb.platformBankAccount.create({ data });
  res.status(201).json({ bankAccount });
}));

router.patch('/payment-settings/banks/:id', asyncHandler(async (req, res) => {
  const data = bankAccountBody.partial().parse(req.body);
  const bankAccount = await platformDb.platformBankAccount.update({ where: { id: req.params.id }, data });
  res.json({ bankAccount });
}));

router.delete('/payment-settings/banks/:id', asyncHandler(async (req, res) => {
  await platformDb.platformBankAccount.delete({ where: { id: req.params.id } });
  res.json({ ok: true });
}));

router.post('/payment-settings/upis', asyncHandler(async (req, res) => {
  const data = upiBody.parse(req.body);
  const upi = await platformDb.platformUpiId.create({ data });
  res.status(201).json({ upi });
}));

router.patch('/payment-settings/upis/:id', asyncHandler(async (req, res) => {
  const data = upiBody.partial().parse(req.body);
  const upi = await platformDb.platformUpiId.update({ where: { id: req.params.id }, data });
  res.json({ upi });
}));

router.delete('/payment-settings/upis/:id', asyncHandler(async (req, res) => {
  await platformDb.platformUpiId.delete({ where: { id: req.params.id } });
  res.json({ ok: true });
}));

router.post('/payment-settings/plans', asyncHandler(async (req, res) => {
  const data = planBody.parse(req.body);
  const plan = await platformDb.platformSubscriptionPlan.create({ data });
  res.status(201).json({ plan });
}));

router.patch('/payment-settings/plans/:id', asyncHandler(async (req, res) => {
  const data = planBody.partial().parse(req.body);
  const plan = await platformDb.platformSubscriptionPlan.update({ where: { id: req.params.id }, data });
  res.json({ plan });
}));

router.delete('/payment-settings/plans/:id', asyncHandler(async (req, res) => {
  await platformDb.platformSubscriptionPlan.delete({ where: { id: req.params.id } });
  res.json({ ok: true });
}));

// Pending Payment Submissions Queue
router.get('/payments/pending', asyncHandler(async (_req, res) => {
  const pending = await platformDb.platformPayment.findMany({
    where: { status: 'PENDING' },
    orderBy: { createdAt: 'asc' },
    include: {
      bar: {
        select: { id: true, name: true, slug: true, paymentEnabled: true, freeUntil: true, nextDueDate: true, planNote: true },
      },
    },
  });
  res.json({
    payments: pending.map(({ bar, ...p }) => ({
      ...p,
      bar: { ...bar, billingStatus: computeBarBillingStatus(bar) },
    })),
  });
}));

// Manual Bar Payment Recording & History
router.get('/bars/:id/payments', asyncHandler(async (req, res) => {
  const bar = await platformDb.bar.findUnique({ where: { id: req.params.id } });
  if (!bar) throw new HttpError(404, 'Bar not found');
  const payments = await platformDb.platformPayment.findMany({
    where: { barId: bar.id },
    orderBy: [{ paidAt: 'desc' }, { createdAt: 'desc' }],
  });
  res.json({
    bar: { ...publicBar(bar), billingStatus: computeBarBillingStatus(bar) },
    payments,
  });
}));

router.post('/bars/:id/payments', asyncHandler(async (req, res) => {
  const body = z.object({
    amount: z.number().int().min(0).max(100_000_000), // paise (0 allowed for FREE)
    method: z.enum(['GPAY', 'BANK_TRANSFER', 'CASH', 'FREE']),
    paidAt: optionalFreeUntil,
    periodStart: optionalFreeUntil,
    periodEnd: optionalFreeUntil,
    nextDueDate: optionalFreeUntil,
    reference: z.string().trim().max(120).optional().default(''),
    note: z.string().trim().max(240).optional().default(''),
  }).strict().refine((d) => d.method === 'FREE' || d.amount > 0, {
    message: 'Enter a valid amount greater than 0',
    path: ['amount'],
  }).parse(req.body);

  const bar = await platformDb.bar.findUnique({ where: { id: req.params.id } });
  if (!bar) throw new HttpError(404, 'Bar not found');

  const paidAt = body.paidAt || new Date();
  const nextDue = body.nextDueDate !== undefined ? body.nextDueDate : (body.periodEnd ?? bar.nextDueDate);

  const result = await platformDb.$transaction(async (tx) => {
    const payment = await tx.platformPayment.create({
      data: {
        barId: bar.id,
        amount: body.amount,
        method: body.method,
        status: 'APPROVED',
        paidAt,
        periodStart: body.periodStart || null,
        periodEnd: body.periodEnd || null,
        reference: body.reference,
        note: body.note,
        recordedBy: req.platformAdmin.username,
        reviewedBy: req.platformAdmin.username,
        reviewedAt: new Date(),
      },
    });
    const updatedBar = await tx.bar.update({
      where: { id: bar.id },
      data: {
        paymentEnabled: true,
        freeUntil: null,
        nextDueDate: nextDue,
      },
    });
    return { payment, bar: updatedBar };
  });

  res.status(201).json({
    payment: result.payment,
    bar: { ...publicBar(result.bar), billingStatus: computeBarBillingStatus(result.bar) },
  });
}));

router.patch('/bars/:id/payments/:paymentId', asyncHandler(async (req, res) => {
  const body = z.object({
    action: z.enum(['APPROVE', 'REJECT']),
    nextDueDate: optionalFreeUntil,
    periodStart: optionalFreeUntil,
    periodEnd: optionalFreeUntil,
    note: z.string().trim().max(240).optional(),
    rejectionReason: z.string().trim().max(240).optional().default(''),
  }).strict().parse(req.body);

  const [bar, existing] = await Promise.all([
    platformDb.bar.findUnique({ where: { id: req.params.id } }),
    platformDb.platformPayment.findFirst({ where: { id: req.params.paymentId, barId: req.params.id } }),
  ]);
  if (!bar) throw new HttpError(404, 'Bar not found');
  if (!existing) throw new HttpError(404, 'Payment record not found');
  if (existing.status !== 'PENDING') throw new HttpError(409, 'Payment has already been reviewed');

  const now = new Date();
  if (body.action === 'REJECT') {
    const payment = await platformDb.platformPayment.update({
      where: { id: existing.id },
      data: {
        status: 'REJECTED',
        reviewedBy: req.platformAdmin.username,
        reviewedAt: now,
        rejectionReason: body.rejectionReason || 'Payment could not be verified',
      },
    });
    return res.json({
      payment,
      bar: { ...publicBar(bar), billingStatus: computeBarBillingStatus(bar) },
    });
  }

  const nextDue = body.nextDueDate !== undefined ? body.nextDueDate : (body.periodEnd ?? bar.nextDueDate);
  const result = await platformDb.$transaction(async (tx) => {
    const payment = await tx.platformPayment.update({
      where: { id: existing.id },
      data: {
        status: 'APPROVED',
        reviewedBy: req.platformAdmin.username,
        reviewedAt: now,
        periodStart: body.periodStart !== undefined ? body.periodStart : existing.periodStart,
        periodEnd: body.periodEnd !== undefined ? body.periodEnd : existing.periodEnd,
        note: body.note !== undefined ? body.note : existing.note,
      },
    });
    const updatedBar = await tx.bar.update({
      where: { id: bar.id },
      data: {
        paymentEnabled: true,
        freeUntil: null,
        nextDueDate: nextDue,
      },
    });
    return { payment, bar: updatedBar };
  });

  res.json({
    payment: result.payment,
    bar: { ...publicBar(result.bar), billingStatus: computeBarBillingStatus(result.bar) },
  });
}));

router.delete('/bars/:id/payments/:paymentId', asyncHandler(async (req, res) => {
  await platformDb.platformPayment.deleteMany({
    where: { id: req.params.paymentId, barId: req.params.id },
  });
  res.json({ ok: true });
}));

export default router;
