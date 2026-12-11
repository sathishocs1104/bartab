import test from 'node:test';
import assert from 'node:assert/strict';
import { computeBill, buildPrintableBill } from '../src/services/billService.js';

const item = (overrides = {}) => ({ nameSnapshot: 'Food', priceSnapshot: 100000, qty: 1, status: 'CONFIRMED', typeSnapshot: 'FOOD', discountSnapshot: 20000, ...overrides });

test('20% item offer then 10% final discount charges 72% of original price', () => {
  const bill = computeBill([item()], 2, { discountPercent: 10 });
  assert.equal(bill.subtotal, 100000);
  assert.equal(bill.offerDiscount, 20000);
  assert.equal(bill.discountAmount, 8000);
  assert.equal(bill.total, 72000);
  assert.equal(bill.perMember, 36000);
  assert.equal(new URL(bill.upiUri).searchParams.get('am'), '720.00');
});

test('mixed offer and regular lines receive final discount; taxes use discounted amounts', () => {
  const bill = computeBill([
    item(),
    item({ priceSnapshot: 50000, discountSnapshot: 0 }),
    item({ typeSnapshot: 'BAR' }),
    item({ status: 'PENDING' }),
    item({ status: 'VOIDED' }),
  ], 1, { discountPercent: 10, billingSettings: { gstEnabled: true, gstRate: 5, vatEnabled: true, vatRate: 10 } });
  assert.equal(bill.subtotal, 250000);
  assert.equal(bill.offerDiscount, 40000);
  assert.equal(bill.discountAmount, 21000);
  assert.equal(bill.cgst, 2925);
  assert.equal(bill.sgst, 2925);
  assert.equal(bill.vat, 7200);
  assert.equal(bill.roundOff, 50);
  assert.equal(bill.total, 202100);
});

test('BOGO discount is retained and final discount applies only to remaining payable amount', () => {
  const bill = computeBill([item({ qty: 2, discountSnapshot: 100000, offerSnapshot: { kind: 'BOGO' } })], 1, { discountPercent: 10 });
  assert.equal(bill.offerDiscount, 100000);
  assert.equal(bill.discountAmount, 10000);
  assert.equal(bill.total, 90000);
});

test('removing final discount keeps the offer; 100% final discount leaves zero taxes and total', () => {
  const settings = { gstEnabled: true, gstRate: 5 };
  const removed = computeBill([item()], 1, { discountPercent: 0, billingSettings: settings });
  assert.equal(removed.discountAmount, 0);
  assert.equal(removed.total, 84000);
  const free = computeBill([item()], 1, { discountPercent: 100, billingSettings: settings });
  assert.equal(free.discountAmount, 80000);
  assert.equal(free.cgst, 0);
  assert.equal(free.sgst, 0);
  assert.equal(free.total, 0);
});

test('regular items still receive the same final discount', () => {
  const bill = computeBill([item({ discountSnapshot: 0 })], 1, { discountPercent: 10 });
  assert.equal(bill.total, 90000);
});

test('previously saved receipts are returned unchanged', async () => {
  const receiptSnapshot = { total: 80000, discountAmount: 0, discountPercent: 10 };
  const db = { session: { findUnique: async () => ({ receiptSnapshot }) } };
  assert.equal(await buildPrintableBill('closed-session', db), receiptSnapshot);
});
