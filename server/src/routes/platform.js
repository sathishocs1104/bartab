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
  res.json({ bars: (await platformDb.bar.findMany({ orderBy: { createdAt: 'desc' } })).map(publicBar) });
}));

const logo = z.string().max(400000).refine(value => value === '' || /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value), 'Use a PNG, JPEG or WebP logo under 250 KB');
const optionalPhone = z.string().trim().max(30).optional();
const optionalEmail = z.string().trim().max(120).refine(v => v === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Enter a valid email address').optional();
const optionalCity = z.string().trim().max(80).optional();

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
  }).strict().parse(req.body);
  res.status(201).json({ bar: publicBar(await onboardBar(body)) });
}));

router.patch('/bars/:id', asyncHandler(async (req, res) => {
  const body = z.object({
    enabled: z.boolean().optional(),
    name: z.string().trim().min(1).max(80).optional(),
    logo: logo.optional(),
    ownerPhone: optionalPhone,
    ownerEmail: optionalEmail,
    city: optionalCity,
  }).strict().parse(req.body);
  const bar = await platformDb.bar.update({
    where: { id: req.params.id },
    data: { ...body, ...(body.enabled !== undefined && { accessVersion: { increment: 1 } }) },
  });
  if (body.enabled !== undefined) disconnectBar(bar.id);
  res.json({ bar: publicBar(bar) });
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

export default router;
