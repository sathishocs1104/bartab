import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { MENU, CATEGORIES, CATEGORY_TYPES, CATEGORY_ORDER } from './menuData.js';

const prisma = new PrismaClient();
const prod = process.env.NODE_ENV === 'production';
const weak = new Set(['1234', '9999', '0000', '1111', '123456', '000000']);

async function seed() {
  const name = process.env.MANAGER_NAME || 'Admin';
  const existing = await prisma.staff.findUnique({ where: { name } });
  if (existing && existing.role !== 'MANAGER') throw new Error('MANAGER_NAME belongs to a waiter. Choose a different manager name.');
  if (!existing) {
    const pin = process.env.MANAGER_PIN || (prod ? '' : '9999');
    if (!/^\d{4}$/.test(pin) || (prod && weak.has(pin))) throw new Error('Set MANAGER_PIN to a non-default 4-digit PIN.');
    await prisma.staff.create({ data: { name, role: 'MANAGER', pinHash: await bcrypt.hash(pin, 10) } });
  }
  // Only populate an empty catalogue. Restarts never overwrite manager edits or stock settings.
  const created = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('menu-catalog'))`;
    const replaceMenu = process.argv.includes('--replace-menu');
    if (replaceMenu) {
      const previousItems = await tx.menuItem.count();
      await tx.menuItem.deleteMany();
      await tx.menuCategory.deleteMany();
      await tx.auditLog.create({ data: { actorType: 'SYSTEM', actorId: 'menu-seeder', action: 'MENU_CATALOG_REPLACED', data: { previousItems, newItems: MENU.length, source: 'brochures/menus/' } } });
    } else if (await tx.menuItem.count()) return false;
    await tx.menuCategory.createMany({ data: CATEGORIES.map((name) => ({ name, type: CATEGORY_TYPES[name], sortOrder: CATEGORY_ORDER[name] })), skipDuplicates: true });
    await tx.menuItem.createMany({ data: MENU });
    return true;
  });
  console.log(created ? `Seeded ${MENU.length} menu servings across ${CATEGORIES.length} categories from brochures/menus/. Unconfirmed prices remain stock OFF.` : 'Menu already exists; kept manager prices and availability.');
  console.log('Manager account ready. Add waiters under Admin → Waiters and tables under Admin → Tables.');
}
seed().catch((e) => { console.error(e.message); process.exitCode = 1; }).finally(() => prisma.$disconnect());
