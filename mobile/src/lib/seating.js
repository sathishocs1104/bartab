export const occupiedSeats = (table) =>
  (table?.bookings || [])
    .filter((booking) => booking.session?.status !== 'CLOSED')
    .flatMap((booking) => booking.seats || []);

export const freeSeats = (table) => {
  const taken = new Set(occupiedSeats(table));
  return Array.from({ length: table.seats }, (_, index) => index + 1).filter((seat) => !taken.has(seat));
};

export function pickGuestSeats(tables, firstTableId, count) {
  if (!Number.isInteger(count) || count < 1 || count > 200) return [];
  const first = (tables || []).find((table) => table.id === firstTableId);
  // Keep the chosen table first, then use larger available tables to avoid splitting a group unnecessarily.
  const rest = (tables || [])
    .filter((table) => table.id !== firstTableId)
    .sort((a, b) => freeSeats(b).length - freeSeats(a).length);
  const ordered = [first, ...rest].filter(Boolean);
  const groups = [];
  let left = count;
  for (const table of ordered) {
    if (!left || groups.length === 11) break;
    const seats = freeSeats(table).slice(0, left);
    if (seats.length) groups.push({ tableId: table.id, seats });
    left -= seats.length;
  }
  return groups;
}

export function normalizeGuestPhone(value) {
  const digits = String(value || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
}
