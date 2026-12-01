import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { MENU, CATEGORIES } from './menuData.js';

const prisma = new PrismaClient();
const prod = process.env.NODE_ENV === 'production';
const weak = new Set(['1234', '9999', '0000', '1111', '123456', '000000']);

async function seed() {
  const name = process.env.MANAGER_NAME || 'Admin';
  const existing = await prisma.staff.findUnique({ where: { name } });
  if (existing && existing.role !== 'MANAGER') throw new Error('MANAGER_NAME belongs to a waiter. Choose a different manager name.');
  if (!existing) {
    const pin = process.env.MANAGER_PIN || (prod ? '' : '9999');
    if (!/^\d{4,6}$/.test(pin) || (prod && weak.has(pin))) throw new Error('Set MANAGER_PIN to a non-default 4–6 digit PIN.');
    await prisma.staff.create({ data: { name, role: 'MANAGER', pinHash: await bcrypt.hash(pin, 10) } });
  }
  // Only populate an empty catalogue. Restarts never overwrite manager edits or stock settings.
  const created = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('menu-catalog'))`;
    if (await tx.menuItem.count()) return false;
    await tx.menuCategory.createMany({ data: CATEGORIES.map((name) => ({ name })), skipDuplicates: true });
    await tx.menuItem.createMany({ data: MENU });
    return true;
  });
  console.log(created ? `Seeded ${MENU.length} demo servings across ${CATEGORIES.length} categories. Review demo prices before use.` : 'Menu already exists; kept manager prices and availability.');
  console.log('Manager account ready. Add waiters under Admin → Waiters and tables under Admin → Tables.');
}
seed().catch((e) => { console.error(e.message); process.exitCode = 1; }).finally(() => prisma.$disconnect());
