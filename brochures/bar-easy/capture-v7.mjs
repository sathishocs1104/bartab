// Isolated brochure fixtures: actual built UI, no database or production API.
import express from 'express';
import http from 'node:http';
import { Server } from 'socket.io';
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import WebSocket from 'ws';
import path from 'node:path';

const out = path.resolve('brochures/bar-easy/assets/v7');
mkdirSync(out, { recursive: true });

const app = express();
const server = http.createServer(app);
new Server(server);
app.use(express.json());

import { MENU } from '../../server/prisma/menuData.js';
import { computeBill } from '../../server/src/services/billService.js';

const at = new Date(Date.now() - 12 * 60000).toISOString();
const selected = [
  ['Antiquity', '30 ml'],
  ['Jameson', '30 ml'],
  ['Green Salad', 'Plate'],
  ['Peri Peri Fruits', 'Plate'],
].map(([n, s]) => MENU.find((i) => i.name === n && i.size === s));
if (selected.some((i) => !i)) throw new Error('Fixture item missing');

const items = selected.map((i, n) => ({
  id: 'i' + n,
  menuItemId: 'p' + MENU.indexOf(i),
  name: i.name + ' · ' + i.size,
  nameSnapshot: i.name + ' · ' + i.size,
  price: i.price,
  priceSnapshot: i.price,
  typeSnapshot: i.type,
  qty: 1,
  roundId: 'r1',
  status: 'PENDING',
  waiter: 'Ravi',
  createdAt: at,
}));
const total = items.reduce((n, i) => n + i.price, 0);
const lines = items.map((i) => ({ name: i.name, price: i.price, qty: 1, amount: i.price }));

const tab = {
  session: {
    id: 's1',
    status: 'OPEN',
    table: 'T1',
    seats: [1, 2],
    layout: [{ table: 'T1', seats: [1, 2] }],
    partySize: 2,
    sponsorPays: false,
    awaitingScanCount: 0,
  },
  me: { id: 'm1', name: 'Arun', isOwner: true, approved: true },
  booking: { name: 'Arun', phone: '••••••3210' },
  members: [{ id: 'm1', name: 'Arun', isOwner: true, approved: true }],
  pendingMembers: [],
  activity: [],
  rounds: [{ id: 'r1', n: 1, claimedAt: at, ackedAt: null, ackCode: null }],
  items,
  totals: { confirmedTotal: 0, confirmedCount: 0, pendingTotal: total, pendingCount: 4 },
};
const confirmed = {
  ...tab,
  items: items.map((i) => ({ ...i, status: 'CONFIRMED' })),
  rounds: [{ ...tab.rounds[0], ackCode: '482731' }],
  totals: { confirmedTotal: total, confirmedCount: 4, pendingTotal: 0, pendingCount: 0 },
};
const bill = {
  ...computeBill(confirmed.items, 1, {
    partySize: 2,
    discountPercent: 5,
    billingSettings: { gstEnabled: true, gstRate: 18, vatEnabled: true, vatRate: 14.5 },
  }),
  rounds: [{ id: 'r1', n: 1, confirmedAt: at, lines, total }],
  business: { name: 'Unwind', address: 'Chennai' },
  billNo: 'UW-DEMO-001',
  session: { status: 'BILLING' },
};
writeFileSync(out + '/bill-example.json', JSON.stringify(bill, null, 2));

const billed = {
  ...confirmed,
  session: { ...tab.session, status: 'BILLING' },
  rounds: [{ ...confirmed.rounds[0], ackedAt: at }],
};
const tables = Array.from({ length: 6 }, (_, i) => ({
  id: 't' + (i + 1),
  name: 'T' + (i + 1),
  seats: 4,
  bookings:
    i < 2
      ? [
          {
            id: 'b' + i,
            seats: [1, 2],
            customerName: ['Arun', 'Priya'][i],
            createdAt: at,
            draft: 0,
            awaitingScan: 0,
            session: { status: i === 1 ? 'BILLING' : 'OPEN', counts: { CONFIRMED: 4, PENDING: 0 } },
          },
        ]
      : [],
}));

const todayStr = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
const sampleOffers = [
  {
    id: 'o1',
    name: 'Happy Hours · 20% off Cocktails',
    kind: 'PERCENT',
    percent: 20,
    active: true,
    version: 1,
    startDate: todayStr,
    endDate: todayStr,
    weekdays: [0, 1, 2, 3, 4, 5, 6],
    allDay: false,
    startTime: '10:00',
    endTime: '23:00',
    scope: 'CATEGORIES',
    categories: ['Classic Cocktail', 'Signature Cocktail'],
    menuItemIds: [],
  },
  {
    id: 'o2',
    name: 'Buy 1 Get 1 · Shooters Night',
    kind: 'BOGO',
    percent: null,
    active: true,
    version: 1,
    startDate: todayStr,
    endDate: todayStr,
    weekdays: [0, 1, 2, 3, 4, 5, 6],
    allDay: false,
    startTime: '19:00',
    endTime: '23:30',
    scope: 'CATEGORIES',
    categories: ['Shooters'],
    menuItemIds: [],
  },
];

let mode = 'menu',
  sent = false,
  qrSvg = '';
app.get('/demo-qr.svg', (_, res) => res.type('image/svg+xml').send(qrSvg));
app.get('/api/site', (_, res) =>
  res.json({ platform: false, passwordLogin: false, name: 'Unwind', logo: '' })
);
app.get('/api/session/current', (_, res) =>
  res.json({
    tab: mode.startsWith('bill')
      ? billed
      : mode === 'friends'
        ? { ...confirmed, rounds: [{ ...confirmed.rounds[0], ackedAt: at }] }
        : mode === 'customer-code'
          ? confirmed
          : tab,
  })
);
app.get('/api/admin/waiters', (_, res) =>
  res.json({
    waiters: [
      { id: 'w1', name: 'Ravi', active: true },
      { id: 'w2', name: 'Priya', active: true },
    ],
  })
);
app.get('/api/admin/offers', (_, res) => res.json({ offers: sampleOffers }));
app.get('/api/admin/menu', (_, res) =>
  res.json({
    menu: MENU.map((i, idx) => ({ ...i, id: 'p' + idx })),
    categories: [...new Set(MENU.map((i) => i.category))],
  })
);
app.get('/api/session/bill', (_, res) => res.json(bill));
app.get('/api/staff/sessions/:id/bill', (_, res) => res.json(bill));
app.post('/api/session/invite', (_, res) =>
  res.json({ token: 'demo-invite-not-valid', expiresAt: new Date(Date.now() + 600000).toISOString() })
);
app.post('/api/staff/bookings/:id/send', (_, res) => {
  sent = true;
  res.json({ token: 'demo-first-scan-not-valid', released: false });
});
app.get('/api/staff/tables', (_, res) =>
  res.json({ tables: mode === 'seating' ? tables.map((t) => ({ ...t, bookings: [] })) : tables })
);
app.get('/api/menu', (_, res) =>
  res.json({ menu: MENU.filter((i) => i.active).map((i) => ({ ...i, id: 'p' + MENU.indexOf(i) })) })
);
app.get('/api/staff/bookings/:id', (_, res) =>
  res.json({
    table: { id: 't1', name: 'T1' },
    booking: {
      id: 'b1',
      seats: [1, 2],
      layout: [{ table: 'T1', seats: [1, 2] }],
      partySize: 2,
      customerName: 'Arun',
      customerPhone: '••••••3210',
      createdAt: at,
    },
    draft: ['scanner', 'payment'].includes(mode) || sent ? null : { id: 'draft', items },
    sent: sent ? [{ id: 'r1', token: 'demo-first-scan-not-valid', items }] : [],
    tab:
      mode === 'scanner'
        ? { ...confirmed, me: null }
        : mode === 'payment'
          ? { ...billed, me: null }
          : null,
  })
);
app.get('/api/admin/dashboard', (_, res) =>
  res.json({
    range: { from: '2026-12-07', to: '2026-12-07' },
    summary: {
      sales: 8640000,
      bills: 36,
      average: 240000,
      customers: 112,
      missingHeadcounts: 0,
      unpaid: 0,
      openAmount: 1248000,
      openTabs: 8,
      occupiedTables: 6,
      previousSales: 7200000,
      changePercent: 20,
    },
    chart: Array.from({ length: 12 }, (_, i) => ({
      label: String(i + 12) + ':00',
      amount: [180, 260, 180, 380, 540, 700, 980, 1240, 1100, 1450, 970, 660][i] * 1000,
      bills: 3,
    })),
    payments: [
      { method: 'UPI', count: 20, amount: 4800000 },
      { method: 'CARD', count: 10, amount: 2400000 },
      { method: 'CASH', count: 6, amount: 1440000 },
    ],
    stock: { count: 0, items: [] },
    actions: [],
    waiters: [
      { id: 'w1', name: 'Ravi', active: true, sessions: 20, bills: 20, amount: 4800000, average: 240000 },
      { id: 'w2', name: 'Priya', active: true, sessions: 16, bills: 16, amount: 3840000, average: 240000 },
    ],
    otherCollections: 0,
  })
);
app.use(express.static(path.resolve('client/dist')));
app.get('*', (_, res) => res.sendFile(path.resolve('client/dist/index.html')));

await new Promise((r) => server.listen(4187, '127.0.0.1', r));

const chromeBin = existsSync('/usr/bin/google-chrome')
  ? '/usr/bin/google-chrome'
  : '/home/ocs-48/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome';
const chrome = spawn(
  chromeBin,
  [
    '--headless=new',
    '--host-resolver-rules=MAP bar-easy.demo.test 127.0.0.1',
    '--no-proxy-server',
    '--unsafely-treat-insecure-origin-as-secure=http://bar-easy.demo.test:4187',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--remote-debugging-port=9237',
    '--user-data-dir=/tmp/bar-brochure-v7-chrome',
    'about:blank',
  ],
  { stdio: 'ignore' }
);

let tabs;
for (let n = 0; n < 50; n++) {
  try {
    tabs = await (await fetch('http://127.0.0.1:9237/json')).json();
    break;
  } catch {
    await new Promise((r) => setTimeout(r, 200));
  }
}
const ws = new WebSocket(tabs.find((t) => t.type === 'page').webSocketDebuggerUrl);
await new Promise((r) => ws.once('open', r));
let id = 0;
const pending = new Map();
ws.on('message', (raw) => {
  const x = JSON.parse(raw);
  if (x.id) {
    const p = pending.get(x.id);
    pending.delete(x.id);
    x.error ? p.reject(x.error) : p.resolve(x.result);
  }
});
const cdp = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const n = ++id;
    pending.set(n, { resolve, reject });
    ws.send(JSON.stringify({ id: n, method, params }));
  });
await cdp('Page.enable');
await cdp('Runtime.enable');
await cdp('Page.navigate', { url: 'http://bar-easy.demo.test:4187/' });
await new Promise((r) => setTimeout(r, 700));

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
async function evaluate(expression) {
  const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true });
  if (r.exceptionDetails)
    throw new Error(r.exceptionDetails.text + ' ' + JSON.stringify(r.exceptionDetails.exception));
  return r.result.value;
}
const click = (text) =>
  evaluate(`[...document.querySelectorAll('button')].find(b=>b.textContent.includes(${JSON.stringify(text)}))?.click()`);

async function capture(name, url, w, h, role = 'WAITER') {
  const base = name.replace(/-mobile$/, '');
  mode = base;
  sent = false;
  await cdp('Emulation.setDeviceMetricsOverride', {
    width: w,
    height: h,
    deviceScaleFactor: 2,
    mobile: w === 390,
  });
  await evaluate(
    `localStorage.setItem('bt_staff',JSON.stringify({token:'brochure-demo',staff:{name:'${role === 'MANAGER' ? 'Manager' : 'Ravi'}',role:'${role}'}}));localStorage.setItem('bt_customer_theme','light');localStorage.setItem('bt_waiter_theme','light');localStorage.setItem('bt_manager_theme','light');`
  );
  await cdp('Page.navigate', { url: 'http://bar-easy.demo.test:4187' + url });
  await pause(1700);
  if (base === 'seating') {
    await click('Seat guests');
    await pause(250);
    await evaluate(
      `(()=>{const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;for(const [ph,value] of [['Enter customer name','Arun'],['10-digit number','9000003210'],['No. of guests (optional)','2']]){const e=document.querySelector('input[placeholder="'+ph+'"]');if(e){set.call(e,value);e.dispatchEvent(new Event('input',{bubbles:true}));}}})()`
    );
    await pause(150);
    await click('Auto-pick');
    await pause(150);
  }
  if (['order', 'first-qr'].includes(base)) {
    await click('Place Order');
    await pause(250);
    if (base === 'first-qr') {
      await click('Confirm with Customer');
    }
  }
  if (base === 'food') {
    await click('Food');
  }
  if (base === 'review') {
    await click('Confirm all');
  }
  if (base === 'friends') {
    await click('Close');
    await click('Invite friends');
  }
  if (base === 'payment') {
    await click('Collect payment');
  }
  await pause(600);
  if (base === 'customer-code')
    qrSvg = await evaluate(`new XMLSerializer().serializeToString(document.querySelector('.qr-frame svg'))`);
  if (base === 'bill-detail') {
    await evaluate(`document.querySelector('main section').scrollIntoView({block:'start'})`);
  }
  const text = await evaluate('document.body.innerText');
  writeFileSync(out + '/' + name + '.txt', text);
  if (!text.trim()) throw new Error('Empty screenshot ' + name);
  console.log(name, text.slice(-130).replace(/\n/g, ' | '));
  const shot = await cdp('Page.captureScreenshot', { format: 'png' });
  writeFileSync(out + '/' + name + '.png', Buffer.from(shot.data, 'base64'));
}

try {
  await cdp('Page.addScriptToEvaluateOnNewDocument', {
    source: `window.BarcodeDetector=class {async detect(){return []}};Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{const c=document.createElement('canvas');c.width=640;c.height=480;const x=c.getContext('2d'),im=new Image();im.src='/demo-qr.svg';await im.decode();const paint=()=>{x.fillStyle='#253d38';x.fillRect(0,0,640,480);x.fillStyle='#fff';x.fillRect(180,30,280,410);x.drawImage(im,195,60,250,250);x.fillStyle='#312e81';x.font='bold 25px sans-serif';x.textAlign='center';x.fillText('Round 1 · Arun',320,355);x.fillText('482731',320,400)};paint();setInterval(paint,100);return c.captureStream(10)}});`,
  });
  const onlyArg = process.argv.find((a) => a.startsWith('--only='));
  const only = onlyArg ? new Set(onlyArg.slice(7).split(',')) : null;
  const runIf = async (n, url, w, h, role) => {
    if (!only || only.has(n)) await capture(n, url, w, h, role);
  };
  for (const n of ['tables', 'seating']) {
    await runIf(n, '/staff', 800, 1280);
    await runIf(n + '-mobile', '/staff', 390, 844);
  }
  for (const n of ['menu', 'food', 'order', 'first-qr']) {
    await runIf(n, '/staff/booking/b1', 800, 1280);
    await runIf(n + '-mobile', '/staff/booking/b1', 390, 844);
  }
  for (const n of ['customer', 'review', 'customer-code', 'friends']) await runIf(n, '/tab', 390, 844);
  await runIf('scanner', '/staff/booking/b1', 800, 1280);
  for (const n of ['bill', 'bill-detail']) await runIf(n, '/bill', 390, 844);
  await runIf('payment', '/staff/booking/b1', 800, 1280);
  await runIf('payment-mobile', '/staff/booking/b1', 390, 844);
  await runIf('dashboard', '/admin/dashboard', 800, 1280, 'MANAGER');
  await runIf('dashboard-mobile', '/admin/dashboard', 390, 844, 'MANAGER');
  await runIf('offers', '/admin/offers', 800, 1280, 'MANAGER');
  await runIf('offers-mobile', '/admin/offers', 390, 844, 'MANAGER');
} finally {
  ws.close();
  chrome.kill();
  server.close();
  process.exitCode = 0;
  setTimeout(() => process.exit(), 100);
}
