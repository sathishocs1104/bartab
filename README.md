# 🍸 Easy Bar

**Easy Bar** is a bar order-verification system. The waiter adds items to a party's tab; the customer sees **every item live on their own phone** (a web page: no app, no login) and confirms or rejects it. The bill contains **only what the customer confirmed**, and the system is built so that staff cannot cheat and a drunk customer cannot be tricked.

> Stack: React + Vite + Tailwind · Node.js + Express + Socket.io · PostgreSQL + Prisma · zod · JWT. Dark, mobile-first UI (phone / tablet / desktop). English + Tamil.

---

## Table of contents
1. [Golden rules](#golden-rules)
2. [Feature list](#feature-list)
3. [How an evening works](#how-an-evening-works)
4. [Quick start (local)](#quick-start-local)
5. [Configuration](#configuration)
6. [Security rules → where enforced](#security-rules--where-enforced)
7. [Fraud detection](#fraud-detection)
8. [Tests](#tests)
9. [Deploy](#deploy)
10. [Codespaces demo](#codespaces-demo)
11. [Project structure](#project-structure)
12. [Known limits](#known-limits)

---

## Golden rules
- **Waiter** can only **add** items and **request** voids or the bill (plus take payment and close the tab at the end).
- **Approved customers**, including friends, can **confirm or reject** items. Only the **tab owner** can **approve voids** and **request the bill** (which the waiter may do too).
- Customer **Reject** immediately cancels that item; it is excluded from the bill and needs no manager resolution. Managers can still resolve legacy disputes, reset tabs and manage tables/menu.
- Enforced **on the server**, never only in the UI.

---

## Feature list

### 👤 Customer (web page, no app, no login)
- **Start a tab by scanning the waiter's order QR**: the first phone to scan becomes the **owner**. Identity is a random device id in an `httpOnly` cookie.
- **Live tab** (Socket.io): items appear instantly, grouped by batch under **Current** (awaiting waiter verification) and **Past** (waiter verified) tabs, with status badges: *Check this* (pending), *Confirmed*, *Cancel?*, *Cancelled* (legacy disputed items may still appear).
- **Confirm or reject** each pending item, or **Confirm all**: a review sheet lists every item and the total first, tags **NEW** items, flags **⚠ Check quantity** for big lines (≥ 6 qty or ≥ ₹2,000) and says *"Nothing is billed until YOU confirm."* **5-second undo** after rejecting. Tab confirmations save immediately. The waiter QR stays hidden while a round has pending items, then opens automatically for the owner and approved friends when review is complete.
- **Join by friends**: the owner taps **👥 Invite friends** and shows a QR → friends scan to request access (10 min, max 5 people). Both invite and waiter QR joins need the owner's approval via a **full-screen popup** (voice + vibration; "Not now" closes it and shows the page underneath).
- **Request bill** (owner) → everyone is taken to the **overall bill**: round-wise receipt (confirmation time, item quantities × prices, round subtotals), server-calculated total, equal split (or none when one sponsor pays), and "Your waiter has been notified". **No UPI QR and no self-close on the customer side**: the waiter takes payment.
- **Waiter verification code**: once every item in a batch is confirmed, a floating **📲 Show code** button appears (always reachable, even with a very long order) and opens a full-screen QR + 6-digit code for the waiter to scan.
- **Activity feed + alerts**: who joined, who confirmed, who rejected, new batches, cancel requests. **🚩 Report a problem** (even from the "waiting for approval" screen, which names the host) goes to the manager.
- **Sound: only for people joining.** The page is silent except for one chime + spoken warning when **another person joins or asks to join the same tab** ("Careful! X joined your tab…"). English, or Tamil when the phone has a Tamil voice; 🔊/🔇 toggle; starts after the first tap (browser rule). New items, bill and close are shown on screen only.
- Shows what the waiter entered when seating the party: name, mobile (masked for non-owners), party size, "one person pays the whole bill".
- **Tamil / English** toggle, haptic feedback, 56 px+ buttons, high-contrast dark UI, tested at 360 px.

### 🧑‍🍳 Waiter (PIN login)
- **Tables screen**: seat map per table, free seats, bill-request highlights, live counts (pending / confirmed / disputed / void?).
- **Seat guests**: pick seats, optional **name + mobile**, optional **party size**, **Auto-pick seats**, and **one party over several tables** (e.g. 6 friends on T1 seats 1-4 + T2 seats 1-2). A party is **one booking → one tab → one bill**. Optional **"sponsor pays the whole bill"**. Seats can never be double-booked on any table.
- **Take the order**: categories, **search**, big tap targets, qty quick buttons (1-6) with a *big quantity, sure?* check, **notes** per item. Items sit in a draft until **Send**.
  - First batch → shows a **QR** the customer scans (that scan starts the tab).
  - Every later batch → **Send to customer** → appears directly on the customer’s open page → customer confirms/rejects → waiter scans the customer code to verify.
  - **Show QR again** if a customer lost the page; new phones become *pending members* the owner approves.
- **Live item status**, **request void** (reason required; owner must approve), **notes** on disputed items.
- **Verify** each batch by **scanning the customer's code with the camera** or **typing the 6-digit code** (bound to that batch; there is no scan-less shortcut).
- **🧾 Generate bill**: the waiter (or manager) can request the bill exactly like the customer's *Request bill* (customer phones jump to the bill; logged with the waiter's name).
- **Bill requested by a customer** → vibration + a banner on every staff phone; the table pulses on the Tables screen.
- **Collect payment** → Cash / UPI / Card (optional UPI QR for the customer to scan on the waiter's screen), then the tab closes and the seats free up.
- **🖨 Print bill** (80 mm / 58 mm thermal or A4), also offered right after payment.
- **🚪 Customer left without paying**: closes the tab with a mandatory reason; what was owed is recorded as *unpaid*.
- Cancel a booking the customer never started; **change own PIN**.

### 🧑‍💼 Manager (PIN login)
- **Appearance**: Light / Dark switch in the desktop sidebar or mobile More menu. The choice is saved on this device. Waiter/customer screens and the shared login always use the light palette, including dialogs, dropdowns and bills.
- **Dashboard**: Today / Yesterday / This week (Monday onward) / This month / custom dates, all in India time, plus a waiter filter. Paid sales use the recorded close time and Cash/UPI/Card payments; escaped and force-reset tabs are excluded. Sales comparisons use the preceding equal-day range, capped at the same elapsed time for the current period.
- **Collections and live work**: paid bills, average bill, recorded party headcount (with missing-headcount count), escaped amount, hourly/daily sales chart and payment split. Open amounts, occupied tables, pending reviews/scans/payments, tabs open over two hours and stock availability show the current state independently of the selected historical date range.
- **Waiter attribution**: the payment-closing audit identifies exactly one collector per bill. Manager/unknown collections remain in overall sales, displayed separately from waiter totals. Sessions handled counts sessions started in the range where the waiter seated the party or added orders; multiple waiters may handle one session. Action links open the matching session bill.
- **Waiters**: create separate name/PIN logins, rename, reset PINs and enable/disable access. Changes revoke existing logins; order/audit history remains intact. Manager login opens the Dashboard.
- **Tables & seats**: add a table or **add many** at once, edit name/seats, disable (never deleted).
- **Menu & stock**: search by item/category/size, filter availability, and group serving sizes under one item. Each serving has its own price and stock switch. Use **All sizes off/on** for a whole item.
- **Categories** (Menu → Categories): add, rename, or turn a category off/on. Menu editing uses a category dropdown; existing free-text categories are imported automatically.
- **Waiter ordering**: category → item → serving size → quantity. Single-size items are selected automatically; multiple sizes require a choice. Menu changes update connected waiter screens immediately.
- **Stock off** blocks new additions across all tables; it never deletes menu entries or existing orders. Items already added, including draft orders, retain their original name, serving size and price through customer confirmation and billing. Re-enabling a category preserves each serving's individual stock setting.
- This is manual availability control, not an automatic quantity-based inventory counter. To update an existing local installation, run `npm -w server run db:push` before starting the app; Docker already applies the additive schema update at startup.
- **Legacy disputes**: charge or void an existing disputed item, **reason required**. New customer rejections are cancelled directly and do not enter this queue.
- **Sessions & bill history**: filter by table / status / date / *Escaped (unpaid)*; party layout (T1 + T2), party size, sponsor; **View bill** (receipt, items *not* on the bill, batches with who added what, payment method and amount); **🖨 Print**.
- **Close** (record Cash/UPI/Card), **Customer escaped**, **Reset** a stuck tab (reason required), **Override verify** (customer phone lost; reason required).
- **Audit log** (every status change), with flags and a **Waiter report** (see [Fraud detection](#fraud-detection)).

### 🛠 Platform
- Every mutation writes an **AuditLog row in the same DB transaction**. No `DELETE` on order items anywhere.
- **Money is integer paise**, formatted only in the UI. Item name and price are **snapshotted** at add time.
- Per-table / per-booking **advisory locks** (no double seat, no two owners).
- Staff PINs bcrypt-hashed, JWT 12 h, login throttling, in-app **Change PIN** (weak PINs refused).
- **Printable bill** from the server (business header, bill no., items, total, payment status), via the browser print dialog: pick any connected printer.
- Production safety checks (refuses to start with weak `JWT_SECRET`, default UPI id, insecure cookies, weak seed PINs).

---

## How an evening works
1. **Manager** (once): adds tables (name + seats) and the menu.
2. **Waiter** seats the guests → **Seat guests** → seats (+ name/mobile/party size) → takes the order → **Send & show QR**.
3. **Customer** scans the QR (first scan = owner) → sees the items → **Reject** anything wrong → **Confirm all** → sees a code → the waiter **Verifies** it.
4. Later rounds: the waiter adds items → **Send to customer** → items appear automatically → confirm/reject → waiter scans the customer code to verify. The customer scans the waiter’s QR only for the first order. All rounds must be verified before requesting the bill or closing after payment.
5. **Customer** taps **Request bill** → all phones open the bill; staff phones ring. The **waiter** collects payment, records Cash/UPI/Card, closes the tab and can **print** the receipt.
6. **Manager** reviews history, disputes, flags and the waiter report.

**Big group (birthday party):** one booking over several tables with a sponsor: *Seat guests → party size 6 → Auto-pick seats → tick "One person pays the whole bill"*. One QR, one owner (the sponsor), one bill; the rest of the group can join with the sponsor's invite QR.

---

## Quick start (local)
Requires Node 20+, Docker.

```bash
npm install
cp server/.env.example server/.env
npm run db:up        # PostgreSQL in Docker (port 5433)
npm run db:setup     # schema + seed (wait ~10 s after db:up)
npm run dev          # API :4100 + web :5173 (reachable from phones on the LAN)
npm test             # 74 vitest/supertest tests (separate bartab_test DB)
```

- Dev manager login: `Admin / 9999` (local only, unless overridden by `MANAGER_NAME` / `MANAGER_PIN`). Create waiter logins under **Admin → Waiters**.
- Open the staff app via the PC's **LAN address** (not `localhost`) so the QR points somewhere a phone can reach.
- The waiter's phone is blocked from scanning customer QRs; for one-browser testing set `ALLOW_STAFF_SCAN=true` (already in `.env.example`; ignored in production).
- Camera scanning needs **https** or `localhost`. Over plain LAN http, type the 6-digit code.
- No tables or waiters are seeded: the manager adds them (**Admin → Tables / Waiters**).
- Fresh installs include **288 sample servings across 26 categories**, based on `easy_bar_complete_drinks_menu_mrp_guide.md`. Categories belong to Bar or Food; Bar items support Local, Imported or Not applicable. Spirit options are 30 ml and full bottle; beers, wines, cocktails and mixers have their own serving labels. Derived spirit bottle prices are stock OFF until reviewed. The three wine listings with separate tax in the guide also start OFF pending final selling-price review. Beer entries are generic guide examples for the manager to rename to stocked brands. The food list from `the_neighborhood_bar_menu.md` adds 47 dishes / 55 servings across eight Food categories, including the separately priced curry, Au-Gratin and pasta choices. Names and prices are required; descriptions are optional.
- To add only the supplied food menu to an existing installation, run `npm -w server run db:push` then `npm run db:seed:food`. Repeating this command preserves existing prices, descriptions and stock settings.
- To replace only the menu catalogue with this new sample, run `npm run db:menu:replace` after `npm -w server run db:push`. This preserves bookings, orders, bill snapshots and staff. Ordinary seeding never replaces existing menu edits.
- To deliberately erase local data and reinstall the demo menu, back up first, then explicitly run `BARTAB_CONFIRM_ERASE=ERASE_ALL_DATA npm run db:fresh` (blocked in production). This resets the database configured in `server/.env`, then creates the manager and menu. Ordinary `db:seed` / Docker restarts only fill an empty menu and preserve edits, stock settings and existing PINs.

---

## Configuration
`server/.env` (see `server/.env.example`). In production these live in your host's dashboard.

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `JWT_SECRET` | 32+ random chars (required in production) |
| `COOKIE_SECURE` | `true` in production (device cookie must be Secure) |
| `UPI_ID`, `UPI_NAME` | Bar's UPI id (shown to the **waiter** for UPI payments) and payee name |
| `BUSINESS_NAME`, `BUSINESS_ADDRESS`, `BUSINESS_PHONE`, `BUSINESS_GSTIN` | Header of the printed bill |
| `MANAGER_PIN`, `MANAGER_NAME` | Initial manager account (production refuses weak PINs; seed never overwrites a changed PIN) |
| `ALLOW_STAFF_SCAN` | Dev/demo only |

---

## Security rules → where enforced
| Rule | Enforcement |
|---|---|
| Tabs start only when a **customer** scans a waiter-minted QR; first scanner = owner; others need approval | `roundService.claimRound` (advisory lock), `sessionService.approveMember`, invite flow |
| Staff JWT ↔ customer cookie separation | `requireCustomer` (403 on `Authorization`), `requireStaff` (403 on customer cookie) |
| A phone that logged in as staff can't act as a customer | `staffDevice` cookie + `blockStaffDevice` |
| Staff never send prices; snapshots | `roundService.addToRound`, zod strips unknown fields |
| No delete of OrderItem | no DELETE route; a test greps the source |
| Audit row in the same transaction | `audit(tx, …)` inside every `$transaction` |
| No auto-confirm | only `transition()` PENDING→CONFIRMED by an approved OWNER or MEMBER |
| Total from CONFIRMED items only, on the server | `billService.computeBill` |
| No items on a BILLING/CLOSED tab | `addToRound` / `sendRound` → 409 |
| Reset / dispute resolve need manager + reason | zod `min(1)` + role gate |
| Status machine, all others → 409 | `itemService.transition()` |
| A batch is verified only with the customer's own code | `acknowledgeRound` (batch-bound); manager override logged with reason |
| Customers get no payment link or close endpoint | `/session/bill` strips UPI; no customer close route |

---

## Fraud detection
Signals only point the manager at something worth a look (nothing is blocked):
- **Same phone started 3+ tabs** in 14 days (an accomplice who keeps owning the waiter's tabs).
- **Batch confirmed within 12 s** of reaching the customer (blind confirm).
- **Customer reports** ("Report a problem").
- **Waiter report** (Audit page, last 7 days): items added, **% rejected by customers**, billed amount, void requests, escaped tabs, manual verifies, repeat owner phones, instant confirms; outliers get **⚠ Review**.
- Customers see an Activity feed and an alert when someone joins their tab.

---

## Tests
Set `BARTAB_TEST_DATABASE_URL` to use a separate test instance; the database name must end in `_test`. The test setup resets that database only.

`npm test` runs 74 vitest + supertest tests against a throw-away `bartab_test` database: role separation, price snapshots, no-delete, status machine, billing totals, audit-row-per-mutation, seats/tables/menu management, multi-table parties, invites, scan-only verification, escaped customers, detection flags, printable bill, PIN change, and more.

---

## Deploy

AWS existing installation update: [Basic deploy and menu-seed replacement commands](DEPLOY.md).

One host, one https origin (cookies, sockets and the waiter's camera scan all need it). The `Dockerfile` builds the client and Express serves client + API + Socket.io.

1. Push to GitHub (`server/.env` is git-ignored).
2. Render → **New → Blueprint** → select the repo (uses `render.yaml`: web service `easy-bar` + Postgres).
3. Fill the prompted values: `UPI_ID`, `UPI_NAME`, `MANAGER_PIN` (4 digits, not 1234/9999/0000). `JWT_SECRET` is generated; `COOKIE_SECURE=true` is preset. Optionally `BUSINESS_*` for the printed bill.
4. First boot runs `prisma db push` + seed (creates the manager account and demo menu; the manager adds waiters/tables and edits menu prices).
5. Open `https://<service>.onrender.com/staff/login`.

Plans in `render.yaml` are paid (always-on web, persistent DB): the free tiers sleep / expire. `db push` is non-destructive here (it aborts instead of dropping data); move to `prisma migrate` before production data matters.

---

## Codespaces demo
`.devcontainer/` auto-starts everything on every (re)start: Postgres, schema, seed, `npm run dev` (logs: `/tmp/bartab-start.log`, `/tmp/bartab-dev.log`). After "Restart codespace": wait ~1 min, then **Ports → 5173 → Port Visibility → Public**. Raise the idle timeout (max 4 h) at github.com/settings/codespaces. Demo only: customers see GitHub's one-time warning page, and Codespaces stop when idle. Use the Render deploy for real customers.

---

## Project structure
```
/client                  React + Vite + Tailwind
  /src/pages/customer    TabPage, JoinWaiting, BillPage, ScanPage
  /src/pages/staff       Login, Tables, AddItems (order screen)
  /src/pages/admin       Disputes, Sessions, ManageTables, ManageMenu, AuditLog
  /src/components        ItemCard, PrintBill, JoinRequestModal, CodeScanner, StaffShell, …
  /src/lib               api, socket, i18n (EN/TA), voice, format
/server
  /src/routes            customer.js, staff.js, manager.js
  /src/middleware        requireCustomer, requireStaff, requireManager
  /src/services          roundService, bookingService, sessionService, itemService,
                         billService, tableService, tabService, detectionService, layout, audit
  /src/socket            Socket.io rooms + live push
  /prisma                schema.prisma, seed.js
  /tests                 vitest + supertest
/.devcontainer           Codespaces auto-start
Dockerfile, render.yaml, docker-compose.yml
```

---

## Known limits
- **No payment gateway / payment verification**: the waiter takes the payment and records the method; the app does not confirm that money arrived.
- Bill has **no GST/service-charge/discount/tip** calculation (the GSTIN is printed if set); the split is equal only.
- Items still *pending* when the waiter closes the tab are simply **not billed**.
- Detection **points, it does not prevent**: a patient accomplice on a fresh phone can still confirm fake items. SMS OTP on the booked mobile number would be the strongest fix (not built).
- Waiter management supports create, rename, PIN reset and enable/disable; managers cannot be created or edited through the waiter page.
- Printing uses the browser's print dialog (the browser cannot list printers itself).


### Customer access recovery and backups

When the owner loses cookies/phone access, the waiter opens the existing booking → **Restore customer access**, verifies the customer in person and enters the exact booking mobile number. The customer scans the recovery QR. It expires after five minutes, works once, and a newer QR invalidates the previous one. Orders, rounds, booking time and the bill remain unchanged; the previous owner loses approval. Recovery works for OPEN and BILLING sessions. Friends retain their existing approval. Staff phones cannot claim recovery in production. Older bookings without a saved mobile cannot use this flow; do not reset their tables to recover access.

Run `npm run db:backup` before bar testing and before database maintenance. Requires `pg_dump`/`pg_restore` compatible with the PostgreSQL server. This creates a private custom-format archive in `backups/`, validates its archive directory, and never changes live data. Override the destination with `BARTAB_BACKUP_DIR`. Copy backups to separate protected storage; a same-disk backup does not protect against disk loss. No recurring backup schedule is installed by this command.

To test restoration, create a separate empty database and run `pg_restore --no-owner --no-acl --dbname=<isolated-test-database> <backup.dump>`. Verify session/order counts and bills before relying on recovery. Do not restore over the live database. `db:fresh` erases all data and now requires an explicit confirmation variable; normal restarts and seeding do not erase history.
