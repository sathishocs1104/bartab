import { prisma } from '../db.js';
import { HttpError } from '../errors.js';

// Shared by menu updates and order creation so a stale waiter screen cannot bypass stock-off.
export const lockMenu = (tx) => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('menu-catalog'))`;
export const menuLabel = (item) => item.size ? `${item.name} · ${item.size}` : item.name;

// Import legacy free-text categories without changing existing items or order snapshots.
export async function listCategories() {
  return prisma.$transaction(async (tx) => {
    await lockMenu(tx);
    const legacy = await tx.menuItem.findMany({ distinct: ['category'], select: { category: true, type: true } });
    if (legacy.length) await tx.menuCategory.createMany({ data: legacy.map(({ category, type }) => ({ name: category, type })), skipDuplicates: true });
    return tx.menuCategory.findMany({ orderBy: { name: 'asc' } });
  });
}

export async function requireCategory(tx, name) {
  const category = await tx.menuCategory.findUnique({ where: { name } });
  if (!category) throw new HttpError(400, 'Choose a category from the list');
  return category;
}

export async function checkDuplicate(tx, item, exceptId) {
  const duplicate = await tx.menuItem.findFirst({ where: {
    ...(exceptId && { id: { not: exceptId } }),
    name: { equals: item.name, mode: 'insensitive' },
    category: item.category,
    origin: item.origin || 'NOT_APPLICABLE',
    size: { equals: item.size || '', mode: 'insensitive' },
  } });
  if (duplicate) throw new HttpError(409, 'This item and size already exist. Edit it or mark it in stock.');
}
