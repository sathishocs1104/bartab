import { quoteDraft, publicPricing } from './offerService.js';
import { prisma } from '../db.js';
import { HttpError } from '../errors.js';
import { audit } from './audit.js';
import { groupsOf, layoutOf, occupancy, tableNames } from './layout.js';

const ACTIVE = ['OPEN', 'BILLING'];

// Waiter seats a party. A party may span several tables (birthday group: T1 seats 1-4 + T2 seats 1-2) and still be ONE
// booking -> one session -> one bill. This is NOT a session: only the customer's scan creates that.
// Seats may never overlap another ACTIVE booking on ANY table (checked under per-table locks, taken in a fixed order).
export function createBooking(staff, tableId, { seats, extraTables = [], partySize, sponsorPays = false, customerName, customerPhone }) {
  return prisma.$transaction(async (tx) => {
    const groups = [{ tableId, seats }, ...extraTables];
    const ids = groups.map((g) => g.tableId);
    if (new Set(ids).size !== ids.length) throw new HttpError(400, 'Each table can appear only once in a party');
    for (const id of [...ids].sort()) await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${id}))`;

    const tables = await tx.table.findMany({ where: { id: { in: ids } } });
    const byId = Object.fromEntries(tables.map((t) => [t.id, t]));
    const occ = await occupancy(tx);
    const clean = groups.map((g) => {
      const t = byId[g.tableId];
      if (!t || !t.active) throw new HttpError(404, 'Table not available');
      const uniq = [...new Set(g.seats)].sort((a, b) => a - b);
      if (uniq.some((n) => n < 1 || n > t.seats)) throw new HttpError(400, `${t.name}: seats must be between 1 and ${t.seats}`);
      const taken = uniq.filter((n) => occ.get(t.id)?.has(n));
      if (taken.length) throw new HttpError(409, `${t.name} seat ${taken.join(', ')} already taken`);
      return { tableId: t.id, seats: uniq };
    });

    const [first, ...rest] = clean;
    const booking = await tx.booking.create({
      data: {
        tableId: first.tableId, seats: first.seats, extraTables: rest, partySize: partySize ?? null, sponsorPays,
        customerName: customerName || null, customerPhone: customerPhone || null, createdByStaffId: staff.id,
      },
    });
    // Phone number is kept out of the audit log on purpose.
    await audit(tx, {
      actorType: 'STAFF', actorId: staff.id, action: 'BOOKING_CREATED',
      data: { bookingId: booking.id, layout: clean.map((g) => `${byId[g.tableId].name}: ${g.seats.join(',')}`), partySize: partySize ?? null, sponsorPays, named: !!customerName },
    });
    return booking;
  });
}

// Extend the existing party; session and orders retain their identities.
export function addBookingSeats(staff, bookingId, { groups, additionalGuests }) {
  return prisma.$transaction(async (tx) => {
    // Match billing's session -> booking lock order.
    const session = await tx.session.findUnique({ where: { bookingId } });
    if (session) await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${session.id}))`;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${bookingId}))`;
    const b = await tx.booking.findUnique({ where: { id: bookingId }, include: { session: true } });
    if (!b) throw new HttpError(404, 'Booking not found');
    if (b.status !== 'ACTIVE' || (b.session && b.session.status !== 'OPEN')) throw new HttpError(409, 'Seats can only be added before billing');
    const ids = groups.map(g => g.tableId);
    if (new Set(ids).size !== ids.length) throw new HttpError(400, 'Each table can appear only once');
    const layout = groupsOf(b).map(g => ({ ...g, seats: [...g.seats] }));
    if (new Set([...layout.map(g => g.tableId), ...ids]).size > 11) throw new HttpError(400, 'A party can use up to 11 tables');
    for (const id of [...ids].sort()) await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${id}))`;
    const tables = await tx.table.findMany({ where: { id: { in: ids } } });
    const occ = await occupancy(tx);
    let addedSeats = 0;
    for (const g of groups) {
      const t = tables.find(t => t.id === g.tableId);
      if (!t?.active) throw new HttpError(404, 'Table not available');
      const seats = [...new Set(g.seats)].sort((a, b) => a - b);
      if (seats.some(n => n < 1 || n > t.seats)) throw new HttpError(400, `${t.name}: invalid seats`);
      if (seats.some(n => occ.get(t.id)?.has(n))) throw new HttpError(409, `${t.name}: selected seats are already taken. Refresh and choose free seats.`);
      addedSeats += seats.length;
      const existing = layout.find(g => g.tableId === t.id);
      if (existing) existing.seats = [...existing.seats, ...seats].sort((a, b) => a - b);
      else layout.push({ tableId: t.id, seats });
    }
    if (additionalGuests > addedSeats) throw new HttpError(400, 'Select a seat for each additional guest');
    const partySize = b.partySize === null ? null : b.partySize + additionalGuests;
    if (partySize > 200) throw new HttpError(400, 'A party can have up to 200 guests');
    const [first, ...extraTables] = layout;
    await tx.booking.update({ where: { id: bookingId }, data: { seats: first.seats, extraTables, partySize } });
    await audit(tx, { sessionId: b.session?.id ?? null, actorType: 'STAFF', actorId: staff.id, action: 'BOOKING_SEATS_ADDED', data: { bookingId, groups, additionalGuests } });
    return { sessionId: b.session?.id ?? null };
  });
}

export function cancelBooking(staff, bookingId) {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${bookingId}))`;
    const b = await tx.booking.findUnique({ where: { id: bookingId }, include: { session: true, table: true } });
    if (!b) throw new HttpError(404, 'Booking not found');
    if (b.status !== 'ACTIVE' || b.session) throw new HttpError(409, 'Only a booking the customer has not started can be cancelled');
    await tx.booking.update({ where: { id: bookingId }, data: { status: 'CANCELLED' } });
    await audit(tx, { actorType: 'STAFF', actorId: staff.id, action: 'BOOKING_CANCELLED', data: { bookingId, table: b.table.name, seats: b.seats } });
  });
}

export async function listTablesForStaff() {
  const [tables, bookings, names] = await Promise.all([
    prisma.table.findMany({ where: { active: true } }),
    prisma.booking.findMany({
      where: { status: 'ACTIVE' },
      orderBy: { createdAt: 'asc' },
      include: { session: { select: { id: true, status: true, items: { select: { status: true } }, _count: { select: { members: { where: { approved: true } } } } } }, rounds: { where: { status: { in: ['DRAFT', 'SENT'] } }, select: { status: true } } },
    }),
    tableNames(),
  ]);
  tables.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  return tables.map((t) => ({
    id: t.id,
    name: t.name,
    seats: t.seats,
    bookings: bookings
      .filter((b) => groupsOf(b).some((g) => g.tableId === t.id))
      .map((b) => {
        const s = b.session && ACTIVE.includes(b.session.status) ? b.session : null;
        const count = (st) => (s ? s.items.filter((i) => i.status === st).length : 0);
        return {
          id: b.id,
          createdAt: b.createdAt,
          seats: groupsOf(b).find((g) => g.tableId === t.id).seats, // seats of this party ON THIS TABLE
          layout: layoutOf(b, names),
          partySize: b.partySize,
          sponsorPays: b.sponsorPays,
          primary: b.tableId === t.id,
          customerName: b.customerName,
          customerPhone: b.customerPhone,
          draft: b.rounds.filter((r) => r.status === 'DRAFT').length,
          awaitingScan: b.rounds.filter((r) => r.status === 'SENT').length,
          session: s && {
            id: s.id,
            status: s.status,
            members: s._count.members,
            counts: { PENDING: count('PENDING'), CONFIRMED: count('CONFIRMED'), DISPUTED: count('DISPUTED'), VOID_REQUESTED: count('VOID_REQUESTED') },
          },
        };
      }),
  }));
}

// Everything the waiter needs on one party's screen.
export async function bookingOverview(bookingId) {
  const b = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      table: { select: { id: true, name: true } },
      session: { select: { id: true, status: true } },
      rounds: { where: { status: { in: ['DRAFT', 'SENT'] } }, orderBy: { createdAt: 'asc' }, include: { items: { orderBy: { createdAt: 'asc' } } } },
    },
  });
  if (!b) throw new HttpError(404, 'Booking not found');
  const names = await tableNames();
  const active = b.session && ACTIVE.includes(b.session.status);
  // Re-show-QR for a customer who lost the page / cleared the browser: the claimed round's QR keeps working as a
  // JOIN link while the tab is open (a new phone becomes a pending member and the owner approves it).
  const joinRound = active ? await prisma.round.findFirst({ where: { bookingId, status: 'CLAIMED', token: { not: null } }, orderBy: { claimedAt: 'desc' }, select: { token: true } }) : null;
  const draftRound = b.rounds.find(r => r.status === 'DRAFT');
  const pricing = draftRound ? await quoteDraft(draftRound.items) : null;
  const shape = (r) => ({
    id: r.id,
    status: r.status,
    token: r.status === 'SENT' ? r.token : undefined,
    ...(r.status === 'DRAFT' && pricing ? { pricingQuote: pricing.quote, offerDiscount: pricing.discount } : {}),
    items: (r.status === 'DRAFT' && pricing ? pricing.lines : r.items).filter((i) => i.status === 'PENDING' || (r.status !== 'DRAFT' && i.sessionId)).map((i) => ({ id: i.id, menuItemId: i.menuItemId, name: i.nameSnapshot, price: i.priceSnapshot, ...publicPricing(i), qty: i.qty, type: i.typeSnapshot, waiterNote: i.waiterNote })),
  });
  return {
    booking: { id: b.id, createdAt: b.createdAt, status: b.status, seats: b.seats, layout: layoutOf(b, names), partySize: b.partySize, sponsorPays: b.sponsorPays, customerName: b.customerName, customerPhone: b.customerPhone, table: b.table },
    sessionId: active ? b.session.id : null,
    joinToken: joinRound?.token ?? null,
    draft: b.rounds.filter((r) => r.status === 'DRAFT').map(shape).find((r) => r.items.length) ?? null,
    sent: b.rounds.filter((r) => r.status === 'SENT').map(shape),
  };
}
