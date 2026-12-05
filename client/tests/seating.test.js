import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freeSeats, pickGuestSeats, normalizeGuestPhone } from '../src/lib/seating.js';
const tables = [
  { id: 'a', seats: 4, bookings: [{ seats: [1, 3] }] },
  { id: 'b', seats: 3, bookings: [] },
  { id: 'c', seats: 2, bookings: [{ seats: [1, 2] }] },
];
test('uses only free seats, starting at the selected table and then spilling over', () => {
  assert.deepEqual(freeSeats(tables[0]), [2, 4]);
  assert.deepEqual(pickGuestSeats(tables, 'b', 4), [{ tableId: 'b', seats: [1, 2, 3] }, { tableId: 'a', seats: [2] }]);
});
test('does not invent seats when capacity is insufficient', () => {
  const groups = pickGuestSeats(tables, 'a', 10);
  assert.equal(groups.reduce((sum, g) => sum + g.seats.length, 0), 5);
  assert.equal(groups.some(g => g.tableId === 'c'), false);
});
test('validates guest count and respects the API maximum of 11 tables', () => {
  for (const count of [0, -1, NaN, 1.5, 201]) assert.deepEqual(pickGuestSeats(tables, 'a', count), []);
  const many = Array.from({ length: 20 }, (_, i) => ({ id: String(i), seats: 1, bookings: [] }));
  assert.equal(pickGuestSeats(many, '0', 20).length, 11);
});
test('normalizes pasted Indian numbers without silently truncating invalid numbers', () => {
  for (const input of ['9876543210', '+91 98765 43210', '09876543210', '98765-43210']) assert.equal(normalizeGuestPhone(input), '9876543210');
  assert.equal(normalizeGuestPhone('1234567890123'), '1234567890123');
  assert.equal(normalizeGuestPhone('123'), '123');
});
test('a 15-person party uses two suitable tables instead of splitting across smaller tables', () => {
  const layout = [
    { id: 'chosen', seats: 8, bookings: [] },
    { id: 'small', seats: 2, bookings: [] },
    { id: 'large', seats: 8, bookings: [{ seats: [8] }] },
  ];
  const groups = pickGuestSeats(layout, 'chosen', 15);
  assert.deepEqual(groups, [
    { tableId: 'chosen', seats: [1, 2, 3, 4, 5, 6, 7, 8] },
    { tableId: 'large', seats: [1, 2, 3, 4, 5, 6, 7] },
  ]);
});
