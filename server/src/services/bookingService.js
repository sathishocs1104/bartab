import { prisma } from '../db.js';
import { HttpError } from '../errors.js';
import { audit } from './audit.js';

const ACTIVE = ['OPEN', 'BILLING'];

// Waiter seats a party on specific seats. This is NOT a session: only the customer's scan creates that.
// Seats may never overlap another ACTIVE booking on the same table (checked under a per-table lock).
export function createBooking(staff, tableId, { seats, customerName, customerPhone }) {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${tableId}))`;
    const table = await tx.table.findUnique({ where: { id: tableId } });
    if (!table || !table.active) throw new HttpError(404, 'Table not available');
    const uniq = [...new Set(seats)].sort((a, b) => a - b);
    if (uniq.some((s) => s < 1 || s > table.seats)) throw new HttpError(400, `Seats must be between 1 and ${table.seats}`);
    const busy = (await tx.booking.findMany({ where: { tableId, status: 'ACTIVE' } })).flatMap((b) => b.seats);
    const clash = uniq.filter((s) => busy.includes(s));
    if (clash.length) throw new HttpError(409, `Seat ${clash.join(', ')} already taken`);
    const booking = await tx.booking.create({
      data: { tableId, seats: uniq, customerName: customerName || null, customerPhone: customerPhone || null, createdByStaffId: staff.id },
    });
    // Phone number is kept out of the audit log on purpose.
    await audit(tx, { actorType: 'STAFF', actorId: staff.id, action: 'BOOKING_CREATED', data: { bookingId: booking.id, table: table.name, seats: uniq, named: !!customerName } });
    return booking;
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
  const tables = await prisma.table.findMany({
    where: { active: true },
    include: {
      bookings: {
        where: { status: 'ACTIVE' },
        orderBy: { createdAt: 'asc' },
        include: { session: { include: { items: true, members: true } }, rounds: { where: { status: { in: ['DRAFT', 'SENT'] } }, select: { status: true } } },
      },
    },
  });
  tables.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  return tables.map((t) => ({
    id: t.id,
    name: t.name,
    seats: t.seats,
    bookings: t.bookings.map((b) => {
      const s = b.session && ACTIVE.includes(b.session.status) ? b.session : null;
      const count = (st) => (s ? s.items.filter((i) => i.status === st).length : 0);
      return {
        id: b.id,
        seats: b.seats,
        customerName: b.customerName,
        customerPhone: b.customerPhone,
        draft: b.rounds.filter((r) => r.status === 'DRAFT').length,
        awaitingScan: b.rounds.filter((r) => r.status === 'SENT').length,
        session: s && {
          id: s.id,
          status: s.status,
          members: s.members.filter((m) => m.approved).length,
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
  const active = b.session && ACTIVE.includes(b.session.status);
  // Re-show-QR for a customer who lost the page / cleared the browser: the claimed round's QR keeps working as a
  // JOIN link while the tab is open (a new phone becomes a pending member and the owner approves it).
  const joinRound = active ? await prisma.round.findFirst({ where: { bookingId, status: 'CLAIMED' }, orderBy: { claimedAt: 'desc' }, select: { token: true } }) : null;
  const shape = (r) => ({
    id: r.id,
    status: r.status,
    token: r.status === 'SENT' ? r.token : undefined,
    items: r.items.map((i) => ({ id: i.id, name: i.nameSnapshot, price: i.priceSnapshot, qty: i.qty, waiterNote: i.waiterNote })),
  });
  return {
    booking: { id: b.id, status: b.status, seats: b.seats, customerName: b.customerName, customerPhone: b.customerPhone, table: b.table },
    sessionId: active ? b.session.id : null,
    joinToken: joinRound?.token ?? null,
    draft: b.rounds.filter((r) => r.status === 'DRAFT').map(shape)[0] ?? null,
    sent: b.rounds.filter((r) => r.status === 'SENT').map(shape),
  };
}
