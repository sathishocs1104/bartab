# Easy Bar — local run

```bash
npm install
npm run db:up      # Postgres in Docker (port 5433)
npm run db:setup   # schema + seed
npm run dev        # API :4100 + web :5173 (LAN-reachable for phones)
npm test           # vitest/supertest tests against bartab_test DB
```

Logins: waiter `Venky / 1234`, manager `Admin / 9999`.
## Setup
Manager (`Admin / 9999`) → **Tables** → add tables (name + seats) or "Add many". No tables are seeded.

## Order flow (no table sticker)
0. Waiter: **Seat guests** → pick seat(s) (e.g. T2 seat 5,6), optional name + mobile. One table can hold several parties; seats can't overlap.
1. Waiter: open the party → add items (+ 📝 notes) → **Send to customer** → QR appears on waiter's phone.
2. Customer scans it with the phone camera → first scanner becomes owner and sees the items → confirms/disputes each.
3. Once nothing is pending, the customer's page shows a "show your waiter" QR + 6-digit code → waiter taps **Verify** and scans (or types) it.
4. Close: after the bill is requested, the owner ("I've paid"), the waiter, or the manager can close the tab → seats free up. Blocked while any item is disputed / void-pending.
5. 10 minutes later: new round → new QR → owner scans again; other devices that scan become *pending* until the owner approves.
Open the staff app via the PC's LAN address (not `localhost`) so the QR points to something the phone can reach.

## Security rules → where enforced
| Rule | Enforcement |
|---|---|
| 1-3 sessions/owner/approval | `roundService.claimRound` (advisory lock per table; only a customer scan of a waiter-sent QR starts a session), `approveMember` |
| 4 staff ↔ customer split | `requireCustomer` (403 on Authorization header), `requireStaff` (403 on customer cookie) |
| 5-6 no prices from staff, snapshots | `itemService.addItem`, zod strips unknown fields |
| 7 no OrderItem delete | no DELETE route; test greps source |
| 8 audit in same tx | `audit(tx, …)` inside every `$transaction` |
| 9 no auto-confirm | only `transition()` PENDING→CONFIRMED by OWNER |
| 10 server totals | `billService.computeBill` |
| 11 no add in BILLING/CLOSED | `addItem` → 409 |
| 12 reset | manager role + zod `min(1)` reason |
| 14 device cookie | httpOnly, sameSite=lax, `secure` when `COOKIE_SECURE=true` (set it behind HTTPS) |

Notes: add-item uses zod's default strip (not `.strict()`) because rule 5 says extra fields are *ignored*; all other bodies are `.strict()`.


## Deploy (one host: Render)
The Docker image builds the client and Express serves client + API + Socket.io on one https origin
(cookies, sockets and the waiter's camera scan all need that).

1. Push this folder to a GitHub repo (`server/.env` is git-ignored — never commit it).
2. Render → **New → Blueprint** → select the repo (uses `render.yaml`: web service + Postgres).
3. Fill the prompted values: `UPI_ID` (real), `UPI_NAME`, `MANAGER_PIN`, `WAITER_PIN` (4-6 digits, not 1234/9999/0000).
   `JWT_SECRET` is generated; `COOKIE_SECURE=true` is preset.
4. First boot runs `prisma db push` + seed (creates the two staff accounts only; the manager builds tables and menu in the app).
5. Open `https://<service>.onrender.com/staff/login` → manager → Tables, Menu.

The server **refuses to start** in production if `JWT_SECRET` is short/placeholder, `UPI_ID` is the default,
or `COOKIE_SECURE` is not `true`. Staff can change their own PIN in the app (avatar on phone / "Change PIN" on desktop).
Plans in `render.yaml` are paid (always-on web, persistent DB) — the free tiers sleep / expire.

## Fraud controls (client report)
- Only items the customer confirmed are billed; "Confirm all" first shows every item + total (new batch items tagged NEW).
- A phone that ever logged in as staff is blocked from scanning order/invite QRs (a waiter can't pose as the customer).
  `ALLOW_STAFF_SCAN=true` (dev/demo only, ignored in production) lets one browser be both for testing.
- A batch is verified ONLY by scanning/typing the customer's own code (bound to that batch). No waiter shortcut; manager can override with a reason (customer phone lost).
- Manager → Audit → **Waiter report**: items added, % rejected by customers, voids, escaped tabs, manual verifies; flags outliers.
- Customers see the name/mobile the waiter entered (mobile masked for non-owners).
- Friends join instantly by scanning the **owner's** "Invite friends" QR (10 min, max 5); waiter-QR joins still need owner approval.

## Codespaces demo
`.devcontainer/` auto-starts everything on every (re)start: Postgres, schema, seed, `npm run dev` (log: `/tmp/bartab-dev.log`).
After "Restart codespace": wait ~1 min, then Ports -> 5173 -> Port Visibility -> Public. Idle timeout can be raised to 4h at
github.com/settings/codespaces. This is for demos only; use the Render deploy for real customers.

## Collusion detection (waiter + accomplice) — no SMS
Flags only point the manager at a tab/waiter; nothing is blocked. Manager → Sessions (flag chips) and Audit → Waiter report.
- **Same phone started 3+ tabs** in 14 days (a "friend" who keeps owning the waiter's tabs).
- **Batch confirmed within 12 s** of reaching the customer (blind confirm).
- **Customer reports**: any member (even one waiting for approval) can tap "Report a problem"; the waiting screen shows who the host is.
- Customers see an **Activity** feed (joins, who confirmed, rejects, new batches) and an alert when someone joins their tab.
