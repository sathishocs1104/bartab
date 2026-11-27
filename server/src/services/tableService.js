import { prisma } from '../db.js';
import { HttpError } from '../errors.js';
import { audit } from './audit.js';

// Manager-only table management. Tables are never deleted (history keeps pointing at them) — only deactivated.
const MAX_SEATS = 50;

const occupied = (tx, tableId) => tx.booking.findMany({ where: { tableId, status: 'ACTIVE' }, select: { seats: true } });

export function createTable(manager, { name, seats }) {
  return prisma.$transaction(async (tx) => {
    if (await tx.table.findUnique({ where: { name } })) throw new HttpError(409, `Table ${name} already exists`);
    const table = await tx.table.create({ data: { name, seats } });
    await audit(tx, { actorType: 'MANAGER', actorId: manager.id, action: 'TABLE_CREATED', data: { tableId: table.id, name, seats } });
    return table;
  });
}

// Adds `count` tables named <prefix><n>, continuing after the highest existing number for that prefix.
export function createTables(manager, { count, seats, prefix }) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.table.findMany({ where: { name: { startsWith: prefix } }, select: { name: true } });
    let n = existing.reduce((m, t) => Math.max(m, Number(t.name.slice(prefix.length)) || 0), 0);
    const made = [];
    for (let i = 0; i < count; i++) {
      n += 1;
      made.push(await tx.table.create({ data: { name: `${prefix}${n}`, seats } }));
    }
    await audit(tx, { actorType: 'MANAGER', actorId: manager.id, action: 'TABLE_CREATED', data: { bulk: true, names: made.map((t) => t.name), seats } });
    return made;
  });
}

export function updateTable(manager, id, patch) {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${id}))`;
    const table = await tx.table.findUnique({ where: { id } });
    if (!table) throw new HttpError(404, 'Table not found');
    const taken = (await occupied(tx, id)).flatMap((b) => b.seats);
    if (patch.seats !== undefined && taken.some((s) => s > patch.seats)) throw new HttpError(409, 'A seat above that number is in use right now');
    if (patch.active === false && taken.length) throw new HttpError(409, 'Table has guests seated right now');
    if (patch.name && patch.name !== table.name && (await tx.table.findUnique({ where: { name: patch.name } }))) throw new HttpError(409, `Table ${patch.name} already exists`);
    const updated = await tx.table.update({ where: { id }, data: patch });
    await audit(tx, { actorType: 'MANAGER', actorId: manager.id, action: 'TABLE_UPDATED', data: { tableId: id, from: { name: table.name, seats: table.seats, active: table.active }, patch } });
    return updated;
  });
}

export async function listTablesForAdmin() {
  const tables = await prisma.table.findMany({ orderBy: { name: 'asc' }, include: { bookings: { where: { status: 'ACTIVE' }, select: { seats: true } } } });
  const num = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true });
  return tables.sort(num).map(({ bookings, ...t }) => ({ ...t, occupiedSeats: bookings.flatMap((b) => b.seats).sort((x, y) => x - y) }));
}
