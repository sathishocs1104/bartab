import { legacyHost } from '../src/middleware/tenant.js';
import { config } from '../src/config.js';
// Run with: PLATFORM_ADMIN_USER=... PLATFORM_ADMIN_PASSWORD=... node --env-file=.env scripts/platform-admin.js
import bcrypt from 'bcryptjs';
import { platformDb } from '../src/db.js';
const username = process.env.PLATFORM_ADMIN_USER?.trim();
const password = process.env.PLATFORM_ADMIN_PASSWORD;
try {
  if (!username || username.length > 80 || !password || password.length < 16 || Buffer.byteLength(password, 'utf8') > 72) throw new Error('Set PLATFORM_ADMIN_USER and a 16–72 byte PLATFORM_ADMIN_PASSWORD.');
  const passwordHash = await bcrypt.hash(password, 12);
  await platformDb.platformAdmin.upsert({ where: { username }, create: { username, passwordHash }, update: { passwordHash, active: true, tokenVersion: { increment: 1 } } });
  const existingManager = await platformDb.staff.findFirst({ where: { role: 'MANAGER', active: true, ...(process.env.MANAGER_NAME && { name: process.env.MANAGER_NAME }) } });
  if (existingManager) await platformDb.bar.upsert({ where: { schemaName: 'public' }, update: {}, create: { name: config.business.name, slug: 'original-bar', hostname: legacyHost(), schemaName: 'public', adminName: existingManager.name, managerId: existingManager.id } });
  console.log('Superadmin account ready. Password was not printed or stored in plaintext.');
} catch (error) { console.error(error.message); process.exitCode = 1; }
finally { await platformDb.$disconnect(); }
