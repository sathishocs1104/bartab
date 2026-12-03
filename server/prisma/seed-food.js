import { PrismaClient } from '@prisma/client';
import { FOOD_MENU, FOOD_CATEGORIES } from './foodData.js';
import { CATEGORY_ORDER } from './menuData.js';

const prisma = new PrismaClient();
try {
  const added = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('menu-catalog'))`;
    for (const name of FOOD_CATEGORIES) {
      const existing = await tx.menuCategory.findUnique({ where: { name } });
      if (existing && existing.type !== 'FOOD') throw new Error(`Category ${name} is not Food; resolve its type before importing.`);
      if (!existing) await tx.menuCategory.create({ data: { name, type: 'FOOD', sortOrder: CATEGORY_ORDER[name] } });
    }
    let count = 0;
    for (const item of FOOD_MENU) {
      const existing = await tx.menuItem.findFirst({ where: { category: item.category, name: { equals: item.name, mode: 'insensitive' }, size: { equals: item.size, mode: 'insensitive' }, origin: 'NOT_APPLICABLE' } });
      if (!existing) { await tx.menuItem.create({ data: item }); count++; }
    }
    if (count) await tx.auditLog.create({ data: { actorType: 'SYSTEM', actorId: 'food-seeder', action: 'FOOD_MENU_IMPORTED', data: { added: count, source: 'brochures/menus/' } } });
    return count;
  }, { timeout: 15000 });
  console.log(`Added ${added} food servings. Existing menu prices, stock settings and order history were preserved.`);
} catch (error) { console.error(error.message); process.exitCode = 1; }
finally { await prisma.$disconnect(); }
