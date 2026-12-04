import { PrismaClient } from '@prisma/client';
import { NEIGHBORHOOD_MENU } from './neighborhoodMenuData.js';
import { importNeighborhood } from './importNeighborhood.js';

const prisma = new PrismaClient();
try {
  const result = await prisma.$transaction(async tx => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('menu-catalog'))`;
    const result = await importNeighborhood(tx, NEIGHBORHOOD_MENU);
    if (result.added) await tx.auditLog.create({ data: {
      actorType: 'SYSTEM', actorId: 'neighborhood-seeder', action: 'NEIGHBORHOOD_MENU_IMPORTED',
      data: { ...result, source: 'the_neighborhood_bar_menu (1).md' },
    } });
    return result;
  }, { timeout: 30000 });
  console.log(`Added ${result.added}; skipped ${result.skipped} existing servings. Existing prices, stock, categories and orders preserved.`);
} catch (error) { console.error(error.message); process.exitCode = 1; }
finally { await prisma.$disconnect(); }
