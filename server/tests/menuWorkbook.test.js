import { beforeEach, afterAll, describe, expect, it, vi } from 'vitest';
import ExcelJS from 'exceljs';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { prisma } from '../src/db.js';
import { COLUMNS, exportWorkbook, importWorkbook, parseWorkbook } from '../src/services/menuWorkbook.js';
import * as auditService from '../src/services/audit.js';
import { createApp } from '../src/app.js';

const app = createApp();
let manager;
const item = (patch = {}) => ({ id: '', type: 'BAR', category: 'Rum', name: 'Lime Rum', size: '30 ml', origin: 'LOCAL', price: 219, description: '', active: true, sortOrder: 0, priceNote: '', ...patch });
async function workbook(items) {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet('Menu');
  sheet.addRow(COLUMNS);
  items.forEach(i => sheet.addRow([i.id, i.type, i.category, i.name, i.size, i.origin, i.price, i.description, i.active, i.sortOrder, i.priceNote]));
  return Buffer.from(await book.xlsx.writeBuffer());
}
const run = async items => importWorkbook(manager, await workbook(items));
function counts(result, expected) {
  expect([result.created, result.updated, result.skipped, result.errorCount]).toEqual(expected);
  expect(result.total).toBe(expected.reduce((a, b) => a + b, 0));
  expect(result.rows).toHaveLength(result.total);
  expect(result.notImported).toBe(result.skipped + result.errorCount);
}
beforeEach(async () => {
  vi.restoreAllMocks();
  await prisma.billingSettings.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.orderItem.deleteMany();
  await prisma.round.deleteMany();
  await prisma.member.deleteMany();
  await prisma.session.deleteMany();
  await prisma.booking.deleteMany();
  await prisma.table.deleteMany();
  await prisma.menuItem.deleteMany();
  await prisma.menuCategory.deleteMany();
  await prisma.staff.deleteMany();
  manager = await prisma.staff.create({ data: { name: 'Workbook Manager', role: 'MANAGER', pinHash: await bcrypt.hash('1234', 4) } });
});
afterAll(() => prisma.$disconnect());

describe('menu XLSX import and export', () => {
  it('round trips unpriced inactive items but rejects active zero-price items', async () => {
    counts(await run([item({ price: 0, active: false, priceNote: 'Confirm price' })]), [1, 0, 0, 0]);
    counts(await importWorkbook(manager, Buffer.from(await exportWorkbook())), [0, 1, 0, 0]);
    counts(await run([item({ price: 0, active: true })]), [0, 0, 0, 1]);
    expect(await prisma.menuItem.findFirst()).toMatchObject({ price: 0, active: false, priceNote: 'Confirm price' });
  });
  it('imports blank-ID rows with spreadsheet boolean constants and preserves inactive items', async () => {
    const result = await run([
      item({ active: { formula: 'TRUE()', result: false } }),
      item({ name: 'Inactive Rum', active: { formula: 'false()', result: true } }),
    ]);
    counts(result, [2, 0, 0, 0]);
    expect((await prisma.menuItem.findFirst({ where: { name: 'Lime Rum' } })).active).toBe(true);
    expect((await prisma.menuItem.findFirst({ where: { name: 'Inactive Rum' } })).active).toBe(false);
  });
  it('rejects other Active formulas even with a cached boolean result', async () => {
    counts(await run([item({ active: { formula: '1=1', result: true } })]), [0, 0, 0, 1]);
    expect(await prisma.menuItem.count()).toBe(0);
  });
  it('inserts new rows and updates a matching item without an ID, normalizing case, whitespace and ml', async () => {
    counts(await run([item()]), [1, 0, 0, 0]);
    const original = await prisma.menuItem.findFirst();
    const result = await run([item({ name: ' lime   RUM ', category: ' rum ', size: '30ml', price: 250.50 })]);
    counts(result, [0, 1, 0, 0]);
    const saved = await prisma.menuItem.findMany();
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ id: original.id, price: 25050 });
    expect(result.rows[0].itemId).toBe(original.id);
  });
  it('uses exported IDs for renames and preserves separate serving sizes', async () => {
    await run([item(), item({ size: '60 ml', price: 400 })]);
    const original = await prisma.menuItem.findFirst({ where: { size: '30 ml' } });
    const result = await run([item({ id: original.id, name: 'Renamed Rum', price: 300 })]);
    counts(result, [0, 1, 0, 0]);
    expect(await prisma.menuItem.count()).toBe(2);
    expect(await prisma.menuItem.findUnique({ where: { id: original.id } })).toMatchObject({ name: 'Renamed Rum', price: 30000 });
  });
  it('repeated new rows insert once then update in file order; invalid later rows do not overwrite', async () => {
    const result = await run([item(), item({ price: 300 }), item({ price: -1 })]);
    counts(result, [1, 1, 0, 1]);
    expect(result.rows.map(r => [r.row, r.status])).toEqual([[2, 'CREATED'], [3, 'UPDATED'], [4, 'ERROR']]);
    expect(await prisma.menuItem.count()).toBe(1);
    expect((await prisma.menuItem.findFirst()).price).toBe(30000);
  });
  it('repeated existing IDs update the same record with the last valid value', async () => {
    await run([item()]);
    const { id } = await prisma.menuItem.findFirst();
    counts(await run([item({ id, price: 240 }), item({ id, price: 260 })]), [0, 2, 0, 0]);
    expect(await prisma.menuItem.count()).toBe(1);
    expect((await prisma.menuItem.findFirst()).price).toBe(26000);
  });
  it('reports inserts, updates, conflicts and invalid rows separately with exact Excel rows', async () => {
    await run([item()]);
    const result = await run([item({ name: 'New Rum' }), item({ price: 250 }), item({ id: 'missing' }), item({ price: 'invalid' })]);
    counts(result, [1, 1, 1, 1]);
    expect(result.rows.map(r => [r.row, r.status])).toEqual([[2, 'CREATED'], [3, 'UPDATED'], [4, 'SKIPPED'], [5, 'ERROR']]);
    expect(result.rows.every(r => r.messages.length && r.name && r.size)).toBe(true);
    expect(await prisma.menuItem.count()).toBe(2);
  });
  it('does not overwrite another identity when an ID conflicts or a category belongs to a different type', async () => {
    await run([item(), item({ name: 'Other Rum' })]);
    const other = await prisma.menuItem.findFirst({ where: { name: 'Other Rum' } });
    counts(await run([item({ id: other.id }), item({ type: 'FOOD', origin: 'NOT_APPLICABLE' })]), [0, 0, 2, 0]);
    expect(await prisma.menuItem.count()).toBe(2);
    expect((await prisma.menuItem.findUnique({ where: { id: other.id } })).name).toBe('Other Rum');
  });
  it('serializes concurrent imports so the same new identity is never inserted twice', async () => {
    const buffer = await workbook([item()]);
    const results = await Promise.all([importWorkbook(manager, buffer), importWorkbook(manager, buffer)]);
    expect(results.reduce((n, r) => n + r.created, 0)).toBe(1);
    expect(results.reduce((n, r) => n + r.updated, 0)).toBe(1);
    expect(await prisma.menuItem.count()).toBe(1);
  });
  it('export/re-import round trip preserves IDs, prices and all fields without inserts', async () => {
    await run([item({ price: 219.75, description: 'Lime & spice', priceNote: 'Per serving' }), item({ type: 'FOOD', category: 'Starters', name: 'Paneer', size: 'Plate', origin: 'NOT_APPLICABLE', active: false })]);
    const before = await prisma.menuItem.findMany({ orderBy: { id: 'asc' } });
    const buffer = Buffer.from(await exportWorkbook());
    const exported = new ExcelJS.Workbook();
    await exported.xlsx.load(buffer);
    expect(exported.getWorksheet('Menu').getColumn(9).values.slice(2).sort()).toEqual(['FALSE', 'TRUE']);
    const result = await importWorkbook(manager, buffer);
    counts(result, [0, 2, 0, 0]);
    expect(await prisma.menuItem.findMany({ orderBy: { id: 'asc' } })).toEqual(before);
  });
  it('rolls back all items, categories and audit entries after an unexpected write failure', async () => {
    const original = auditService.audit;
    vi.spyOn(auditService, 'audit').mockImplementationOnce(original).mockRejectedValueOnce(new Error('Simulated audit failure'));
    await expect(run([item(), item({ name: 'Second Rum' })])).rejects.toThrow('Simulated audit failure');
    expect(await prisma.menuItem.count()).toBe(0);
    expect(await prisma.menuCategory.count()).toBe(0);
    expect(await prisma.auditLog.count()).toBe(0);
  });
  it('sample covers every type and rejects malformed/formula workbooks', async () => {
    const sample = await parseWorkbook(Buffer.from(await exportWorkbook(true)));
    expect(sample.errors).toEqual([]);
    expect(new Set(sample.parsed.map(r => r.item.type)).size).toBe(4);
    expect(sample.parsed.every(r => !r.item.active)).toBe(true);
    await expect(parseWorkbook(Buffer.from('not xlsx'))).rejects.toThrow();
    const result = await run([item({ price: { formula: '1+1', result: 2 } })]);
    counts(result, [0, 0, 0, 1]);
    expect(await prisma.menuItem.count()).toBe(0);
  });
  it('HTTP endpoints return authenticated XLSX exports and detailed success/error import reports', async () => {
    const login = await request(app).post('/api/staff/login').send({ name: manager.name, pin: '1234' });
    const token = login.body.token;
    const upload = async items => request(app).post('/api/admin/menu/import').set('Authorization', `Bearer ${token}`).set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').send(await workbook(items));
    const success = await upload([item(), item({ price: 300 }), item({ price: -1 })]);
    expect(success.status).toBe(200);
    counts(success.body, [1, 1, 0, 1]);
    const failure = await upload([item({ id: 'missing' }), item({ price: -1 })]);
    expect(failure.status).toBe(422);
    counts(failure.body, [0, 0, 1, 1]);
    const exported = await request(app).get('/api/admin/menu/workbook').set('Authorization', `Bearer ${token}`);
    expect(exported.status).toBe(200);
    expect(exported.headers['content-type']).toContain('spreadsheetml.sheet');
    expect(exported.headers['cache-control']).toBe('no-store');
    expect((await request(app).get('/api/admin/menu/workbook')).status).toBe(401);
  });
});
