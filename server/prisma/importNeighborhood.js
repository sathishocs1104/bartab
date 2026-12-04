// Never update/delete existing catalogue rows. Shared lock is acquired by caller.
const normalize = value => value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const serving = value => ['serving', 'plate', ''].includes(normalize(value)) ? 'serving' : normalize(value);
export const menuKey = item => `${normalize(item.name)}|${serving(item.size)}`;

export async function importNeighborhood(tx, menu) {
  const categories = await tx.menuCategory.findMany();
  const existing = await tx.menuItem.findMany();
  const keys = new Set(existing.map(menuKey));
  let sortOrder = Math.max(0, ...categories.map(c => c.sortOrder));
  let itemOrder = Math.max(0, ...existing.map(i => i.sortOrder));
  let added = 0;
  let skipped = 0;
  for (const item of menu) {
    if (keys.has(menuKey(item))) { skipped++; continue; }
    let category = categories.find(c => c.name.toLowerCase() === item.category.toLowerCase());
    if (category && category.type !== item.type) throw new Error(`Category ${category.name} has type ${category.type}; expected ${item.type}. No changes committed.`);
    if (!category) {
      category = await tx.menuCategory.create({ data: { name: item.category, type: item.type, sortOrder: ++sortOrder } });
      categories.push(category);
    }
    await tx.menuItem.create({ data: { ...item, category: category.name, sortOrder: ++itemOrder } });
    keys.add(menuKey(item));
    added++;
  }
  return { added, skipped };
}
