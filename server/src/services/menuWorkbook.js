import ExcelJS from 'exceljs';
import { z } from 'zod';
import { prisma } from '../db.js';
import { HttpError } from '../errors.js';
import { lockMenu, listCategories, sortMenu } from './menuService.js';
import { audit } from './audit.js';

export const COLUMNS = ['Item ID', 'Type', 'Subcategory', 'Name', 'Size', 'Origin', 'Price (INR)', 'Description', 'Active', 'Sort Order', 'Price Note'];
const TYPES = ['BAR', 'FOOD', 'BEVERAGES', 'TOBACCO'];
const norm = (v) => String(v ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
const sizeKey = (v) => norm(v).replace(/(\d)\s*ml\b/g, '$1 ml');
const keyOf = (i) => JSON.stringify([i.type, norm(i.category), norm(i.name), sizeKey(i.size), i.origin]);
const schema = z.object({
  id: z.string().max(100), type: z.enum(TYPES), category: z.string().min(1).max(30), name: z.string().min(1).max(60),
  size: z.string().max(30), origin: z.enum(['LOCAL', 'IMPORTED', 'NOT_APPLICABLE']),
  price: z.number().int().min(1).max(10000000), description: z.string().max(1000), active: z.boolean(),
  sortOrder: z.number().int().min(0).max(100000), priceNote: z.string().max(1000),
});

// Reject oversized expanded archives before ExcelJS allocates worksheet contents.
function checkArchive(buffer) {
  if (!Buffer.isBuffer(buffer) || !buffer.length || buffer.length > 2 * 1024 * 1024) throw new HttpError(400, 'Upload an XLSX file up to 2 MB.');
  let end = -1;
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 65557); i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) { end = i; break; }
  }
  if (end < 0) throw new HttpError(400, 'Invalid XLSX archive. Download the sample and save as .xlsx.');
  const count = buffer.readUInt16LE(end + 10);
  let offset = buffer.readUInt32LE(end + 16), expanded = 0;
  if (count > 200 || count === 0) throw new HttpError(400, 'Workbook has too many archive entries.');
  for (let i = 0; i < count; i++) {
    if (offset + 46 > end || buffer.readUInt32LE(offset) !== 0x02014b50) throw new HttpError(400, 'Invalid XLSX archive directory.');
    expanded += buffer.readUInt32LE(offset + 24);
    if (expanded > 20 * 1024 * 1024) throw new HttpError(400, 'Workbook is too large when expanded. Maximum 20 MB.');
    offset += 46 + buffer.readUInt16LE(offset + 28) + buffer.readUInt16LE(offset + 30) + buffer.readUInt16LE(offset + 32);
  }
}

export async function exportWorkbook(sample = false) {
  const categories = await listCategories();
  const rows = sample ? [
    { type: 'BAR', category: categories.find(c => c.type === 'BAR')?.name || 'Rum', name: 'Sample Lime Rum', size: '30 ml', origin: 'LOCAL', price: 21900, description: 'Lime flavoured rum', active: false, sortOrder: 0 },
    { type: 'FOOD', category: categories.find(c => c.type === 'FOOD')?.name || 'Starters', name: 'Sample Paneer Tikka', size: 'Plate', origin: 'NOT_APPLICABLE', price: 25000, description: 'Grilled paneer with spices', active: false, sortOrder: 1 },
  ] : sortMenu(await prisma.menuItem.findMany(), categories);
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet('Menu');
  sheet.addRow(COLUMNS);
  for (const i of rows) sheet.addRow([i.id || '', i.type, i.category, i.name, i.size, i.origin, i.price / 100, i.description, i.active, i.sortOrder, i.priceNote || '']);
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  sheet.autoFilter = { from: 'A1', to: 'K1' };
  sheet.getRow(1).font = { bold: true };
  sheet.columns.forEach((column, index) => { column.width = [28, 18, 24, 32, 18, 22, 18, 50, 14, 14, 35][index]; });
  sheet.getColumn(7).numFmt = '0.00';
  for (let row = 2; row <= Math.max(rows.length + 1, 101); row++) {
    sheet.getCell(row, 2).dataValidation = { type: 'list', allowBlank: false, formulae: ['"BAR,FOOD,BEVERAGES,TOBACCO"'], showErrorMessage: true, error: 'Choose a supported type.' };
    sheet.getCell(row, 6).dataValidation = { type: 'list', allowBlank: false, formulae: ['"LOCAL,IMPORTED,NOT_APPLICABLE"'] };
    sheet.getCell(row, 9).dataValidation = { type: 'list', allowBlank: false, formulae: ['"TRUE,FALSE"'] };
  }
  const reference = book.addWorksheet('Categories');
  reference.addRow(['Type', 'Subcategory', 'Active']);
  categories.forEach(c => reference.addRow([c.type, c.name, c.active]));
  reference.columns.forEach(c => { c.width = 28; });
  const help = book.addWorksheet('Instructions');
  [
    'Edit the Menu sheet. Other sheets are reference only. Keep all column headers.',
    'Type is BAR / FOOD / BEVERAGES / TOBACCO. Subcategory is Rum, Whisky, Starters, etc.',
    'Keep Item ID to update an exported item, including renaming. Leave it blank for new items.',
    'Without ID, matching uses type + subcategory + name + size + origin (case-insensitive; 30ml = 30 ml).',
    'New valid subcategories are created. Existing subcategory/type mismatches are skipped.',
    'Price (INR) is rupees, positive with at most 2 decimal places; maximum 100000. No currency symbols.',
    'Size examples: 30 ml, 60 ml, 750 ml bottle, Plate, Half, Full. Blank means standard serving.',
    'Description and Price Note are optional. Active must be TRUE or FALSE. Sort Order is 0 to 100000.',
    'FOOD origin must be NOT_APPLICABLE. Blank origin defaults to NOT_APPLICABLE.',
    'Blank description/size/price note clears it. Blank sort order defaults to 0. Missing rows are never deleted.',
    'Duplicate identities or IDs within the file are all skipped. Invalid rows are skipped with details.',
    'Maximum 2000 non-empty rows, 2 MB XLSX. Formulas, merged cells, and unknown columns are not accepted.',
    'Valid rows commit together. Unexpected database errors roll back the entire import. Existing orders retain original prices.',
    'Sample rows are examples with stock OFF. Replace or remove them before importing.',
  ].forEach(text => help.addRow([text]));
  help.getColumn(1).width = 130;
  return book.xlsx.writeBuffer();
}

export async function parseWorkbook(buffer) {
  checkArchive(buffer);
  const book = new ExcelJS.Workbook();
  try { await book.xlsx.load(buffer); } catch { throw new HttpError(400, 'Cannot read workbook. Use a valid, unencrypted .xlsx file.'); }
  const sheet = book.getWorksheet('Menu');
  if (!sheet) throw new HttpError(400, 'Missing Menu worksheet. Download the sample format.');
  if (sheet.model.merges?.length) throw new HttpError(400, 'Menu sheet must not contain merged cells.');
  const headers = sheet.getRow(1).values.slice(1).map(v => typeof v === 'string' ? v.trim() : '');
  if (headers.length !== COLUMNS.length || new Set(headers).size !== COLUMNS.length || COLUMNS.some(h => !headers.includes(h))) throw new HttpError(400, `Invalid headers. Required columns: ${COLUMNS.join(', ')}.`);
  const parsed = [], errors = [];
  let total = 0;
  sheet.eachRow((row, number) => {
    if (number === 1 || row.values.slice(1).every(v => v == null || v === '')) return;
    if (++total > 2000) throw new HttpError(400, 'Maximum 2000 non-empty menu rows per import.');
    const issues = [];
    const value = (header) => {
      const v = row.getCell(headers.indexOf(header) + 1).value;
      if (v != null && typeof v === 'object') { issues.push(`${header}: use plain values, not formulas, links or rich text`); return ''; }
      return v ?? '';
    };
    const str = (header) => String(value(header)).trim();
    const amount = str('Price (INR)');
    if (!/^\d+(\.\d{1,2})?$/.test(amount)) issues.push('Price (INR): enter a positive rupee amount with at most 2 decimals');
    const active = str('Active').toUpperCase();
    if (!['TRUE', 'FALSE'].includes(active)) issues.push('Active: must be TRUE or FALSE');
    const order = str('Sort Order');
    if (order && !/^\d+$/.test(order)) issues.push('Sort Order: must be a whole number from 0 to 100000');
    const candidate = { id: str('Item ID'), type: str('Type').toUpperCase(), category: str('Subcategory'), name: str('Name'), size: str('Size'), origin: str('Origin').toUpperCase() || 'NOT_APPLICABLE', price: Math.round(Number(amount) * 100), description: str('Description'), active: active === 'TRUE', sortOrder: Number(order || 0), priceNote: str('Price Note') };
    if (candidate.type === 'FOOD' && candidate.origin !== 'NOT_APPLICABLE') issues.push('Origin: FOOD requires NOT_APPLICABLE');
    if (row.values.slice(COLUMNS.length + 1).some(v => v != null && v !== '')) issues.push('Unexpected values after the last column');
    const checked = schema.safeParse(candidate);
    if (!checked.success) issues.push(...checked.error.issues.map(i => `${i.path.join('.')}: ${i.message}`));
    if (issues.length) errors.push({ row: number, name: candidate.name, messages: issues });
    else parsed.push({ row: number, item: checked.data });
  });
  if (!total) throw new HttpError(400, 'Menu sheet contains no data rows.');
  return { total, parsed, errors };
}

export async function importWorkbook(staff, buffer) {
  const { total, parsed, errors } = await parseWorkbook(buffer);
  return prisma.$transaction(async tx => {
    await lockMenu(tx);
    const categories = await tx.menuCategory.findMany();
    const existing = await tx.menuItem.findMany();
    const plans = [];
    const error = (r, message) => errors.push({ row: r.row, name: r.item.name, messages: [message] });
    for (const r of parsed) {
      const i = r.item;
      const category = categories.find(c => norm(c.name) === norm(i.category));
      const legacyTypes = new Set(existing.filter(m => norm(m.category) === norm(i.category)).map(m => m.type));
      if ((category && category.type !== i.type) || [...legacyTypes].some(t => t !== i.type)) { error(r, 'Subcategory belongs to another type. Correct Type or Subcategory.'); continue; }
      if (category) i.category = category.name;
      const matches = existing.filter(m => keyOf(m) === keyOf(i));
      const target = i.id ? existing.find(m => m.id === i.id) : matches[0];
      if (i.id && !target) { error(r, 'Item ID does not exist. Clear it only if this is a new item.'); continue; }
      if (matches.length > 1 || matches.some(m => m.id !== target?.id)) { error(r, 'Ambiguous or conflicting item identity. Check name, subcategory, origin and size.'); continue; }
      plans.push({ ...r, target });
    }
    const accepted = plans.filter(r => {
      if (plans.some(other => other !== r && (keyOf(other.item) === keyOf(r.item) || (r.target && other.target?.id === r.target.id)))) { error(r, 'Duplicate item identity or Item ID in this file. Keep only one row per serving.'); return false; }
      if (plans.some(other => norm(other.item.category) === norm(r.item.category) && other.item.type !== r.item.type)) { error(r, 'The file assigns this subcategory to multiple types.'); return false; }
      return true;
    });
    let created = 0, updated = 0;
    for (const r of accepted) {
      const { id, ...data } = r.item;
      let category = categories.find(c => norm(c.name) === norm(data.category));
      if (!category) {
        category = await tx.menuCategory.create({ data: { name: data.category, type: data.type } });
        categories.push(category);
      }
      data.category = category.name;
      const saved = r.target ? await tx.menuItem.update({ where: { id: r.target.id }, data }) : await tx.menuItem.create({ data });
      r.target ? updated++ : created++;
      await audit(tx, { actorType: 'MANAGER', actorId: staff.id, action: r.target ? 'MENU_ITEM_UPDATED' : 'MENU_ITEM_CREATED', data: { source: 'XLSX', row: r.row, menuItemId: saved.id, ...(r.target && { from: r.target }), patch: data } });
    }
    return { total, created, updated, skipped: total - created - updated, errors: errors.sort((a, b) => a.row - b.row) };
  }, { timeout: 60000, maxWait: 10000 });
}
