import { test } from 'node:test';
import assert from 'node:assert/strict';
import { importNeighborhood, menuKey } from '../importNeighborhood.js';
import { NEIGHBORHOOD_MENU } from '../neighborhoodMenuData.js';

test('client menu includes all supplied servings and correct types/prices', () => {
  assert.equal(NEIGHBORHOOD_MENU.length, 102);
  assert.equal(new Set(NEIGHBORHOOD_MENU.map(menuKey)).size, 102);

  const pasta = NEIGHBORHOOD_MENU.filter(i => i.name === 'Pasta');
  assert.equal(pasta.length, 6);
  assert.deepEqual(pasta.map(i => i.price), [44900,49900,54900,44900,49900,54900]);
  for (const item of NEIGHBORHOOD_MENU) {
    assert.ok(Number.isInteger(item.price) && item.price > 0);
    const type = item.category === 'Tobacco' ? 'TOBACCO' : /Beer$/.test(item.category) ? 'BAR' : ['Mocktails','Soft Beverages'].includes(item.category) ? 'BEVERAGES' : 'FOOD';
    assert.equal(item.type, type);
  }
});

test('additive import preserves edits and is idempotent across category/name formatting changes', async () => {
  const old = { name: 'CHICKEN-65', size: 'Plate', category: 'Old category', type: 'FOOD', price: 12300, active: false, sortOrder: 4 };
  const rows = [structuredClone(old)];
  const categories = [{ name: 'Old category', type: 'FOOD', active: false, sortOrder: 3 }];
  const tx = {
    menuItem: { findMany: async () => rows.slice(), create: async ({data}) => { rows.push(data); return data; } },
    menuCategory: { findMany: async () => categories.slice(), create: async ({data}) => { categories.push(data); return data; } },
  };
  assert.deepEqual(await importNeighborhood(tx, NEIGHBORHOOD_MENU), { added: 101, skipped: 1 });
  assert.deepEqual(rows[0], old);
  assert.equal(categories[0].active, false);
  const snapshot = JSON.stringify({rows,categories});
  assert.deepEqual(await importNeighborhood(tx, NEIGHBORHOOD_MENU), { added: 0, skipped: 102 });
  assert.equal(JSON.stringify({rows,categories}), snapshot);
});

test('conflicting category type aborts instead of changing existing category', async () => {
  const tx = {
    menuItem: { findMany: async () => [] },
    menuCategory: { findMany: async () => [{ name: 'Non-Veg Appetizers', type: 'BAR', sortOrder: 1 }] },
  };
  await assert.rejects(importNeighborhood(tx, [NEIGHBORHOOD_MENU[0]]), /expected FOOD/);
});


test('tobacco uses configured GST, discount and split; bar keeps VAT', async () => {
  const { computeBill } = await import('../../src/services/billService.js');
  const bill = computeBill([
    { nameSnapshot: 'Gold Flake Kings', typeSnapshot: 'TOBACCO', priceSnapshot: 30000, qty: 1, status: 'CONFIRMED' },
    { nameSnapshot: 'Beer', typeSnapshot: 'BAR', priceSnapshot: 10000, qty: 1, status: 'CONFIRMED' },
  ], 1, { discountPercent: 10, billingSettings: { gstEnabled: true, gstRate: 18, vatEnabled: true, vatRate: 14.5 } });
  assert.equal(bill.cgst, 2430);
  assert.equal(bill.sgst, 2430);
  assert.equal(bill.vat, 1305);
});
