import crypto from 'node:crypto';
import fs from 'node:fs';
import bcrypt from 'bcryptjs';
import { platformDb, tenantDb } from '../db.js';
import { baseHost } from '../middleware/tenant.js';
import { HttpError } from '../errors.js';

const ddl = fs.readFileSync(new URL('../../prisma/tenant-schema.sql', import.meta.url), 'utf8');
export const hashToken = token => crypto.createHash('sha256').update(token).digest('hex');
export const publicBar = ({ schemaName, accessVersion, managerId, ...bar }) => bar;
export const publicAdmin = ({ passwordHash, tokenVersion, ...admin }) => admin;

export async function onboardBar({ name, slug, logo, adminName, password, ownerPhone = '', ownerEmail = '', city = '', paymentEnabled = true, freeUntil = null, planNote = '' }) {
  const schemaName = `bar_${crypto.randomBytes(12).toString('hex')}`;
  const hostname = `${slug}.${baseHost()}`;
  const managerId = crypto.randomUUID();
  const pinHash = await bcrypt.hash(password, 12);
  // DDL and catalogue row commit together, so a failed onboarding leaves no partial bar.
  return platformDb.$transaction(async tx => {
    if (await tx.bar.findFirst({ where: { OR: [{ slug }, { hostname }] } })) throw new HttpError(409, 'This bar address is already in use');
    await tx.$executeRawUnsafe(`CREATE SCHEMA "${schemaName}"`);
    await tx.$executeRawUnsafe(`SET LOCAL search_path TO "${schemaName}"`);
    for (const statement of ddl.split(';').map(s => s.trim()).filter(Boolean)) await tx.$executeRawUnsafe(statement);
    await tx.$executeRawUnsafe(`INSERT INTO "${schemaName}"."Staff" (id, name, role, "pinHash", active, "tokenVersion") VALUES ($1,$2,'MANAGER',$3,true,0)`, managerId, adminName, pinHash);
    return tx.bar.create({ data: { name, slug, hostname, schemaName, logo, adminName, managerId, ownerPhone, ownerEmail, city, paymentEnabled, freeUntil, planNote } });
  }, { timeout: 30000 }).catch(error => {
    if (error.code === 'P2002') throw new HttpError(409, 'This bar address is already in use');
    throw error;
  });
}

export async function resetBarAdminPin(barId, newPin) {
  const bar = await platformDb.bar.findUnique({ where: { id: barId } });
  if (!bar) throw new HttpError(404, 'Bar not found');
  const pinHash = await bcrypt.hash(newPin, 12);
  const updated = await tenantDb(bar.schemaName).staff.updateMany({
    where: { id: bar.managerId, role: 'MANAGER' },
    data: { pinHash, active: true, tokenVersion: { increment: 1 } },
  });
  if (!updated.count) throw new HttpError(404, 'Bar administrator not found');
  return bar;
}
export async function consumeGrant(token, bar) {
  if (!bar) throw new HttpError(401, 'Invalid access link');
  return platformDb.$transaction(async tx => {
    const grant = await tx.barAccessGrant.findUnique({ where: { tokenHash: hashToken(token) } });
    if (!grant || grant.barId !== bar.id || grant.usedAt || grant.expiresAt < new Date()) throw new HttpError(401, 'Access link expired or already used');
    const fresh = await tx.bar.findUnique({ where: { id: bar.id } });
    const admin = await tx.platformAdmin.findUnique({ where: { id: grant.adminId } });
    if (!fresh?.enabled || fresh.accessVersion !== grant.accessVersion || !admin?.active || admin.tokenVersion !== grant.adminVersion) throw new HttpError(401, 'Access revoked');
    const used = await tx.barAccessGrant.updateMany({ where: { id: grant.id, usedAt: null, expiresAt: { gt: new Date() } }, data: { usedAt: new Date() } });
    if (!used.count) throw new HttpError(401, 'Access link already used');
    const staff = await tenantDb(bar.schemaName).staff.findUnique({ where: { id: fresh.managerId } });
    if (!staff?.active || staff.role !== 'MANAGER') throw new HttpError(403, 'Bar administrator is unavailable');
    return { staff, adminId: admin.id, adminVersion: admin.tokenVersion };
  });
}
