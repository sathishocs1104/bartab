import { prisma } from '../db.js';

// A booking = one party. It sits on its first table (tableId/seats) and optionally on more tables (extraTables).
// One party = one session = ONE bill, however many tables it spans.
export const groupsOf = (b) => [{ tableId: b.tableId, seats: b.seats }, ...(Array.isArray(b.extraTables) ? b.extraTables : [])];

// Map tableId -> Set(seat numbers) currently held by ACTIVE bookings (works with prisma or a transaction client).
export async function occupancy(db = prisma) {
  const rows = await db.booking.findMany({ where: { status: 'ACTIVE' }, select: { tableId: true, seats: true, extraTables: true } });
  const map = new Map();
  for (const r of rows) for (const g of groupsOf(r)) {
    if (!map.has(g.tableId)) map.set(g.tableId, new Set());
    for (const seat of g.seats) map.get(g.tableId).add(seat);
  }
  return map;
}

export async function tableNames(db = prisma) {
  return Object.fromEntries((await db.table.findMany({ select: { id: true, name: true } })).map((t) => [t.id, t.name]));
}

// [{ tableId, table: 'T1', seats: [..] }] for display (customer header, waiter screen, printed bill)
export function layoutOf(b, names) {
  return groupsOf(b).map((g) => ({ tableId: g.tableId, table: names[g.tableId] ?? '?', seats: [...g.seats].sort((x, y) => x - y) }));
}
