# AWS deploy commands

AWS-la SSH login pannitu indha commands use pannunga. Project path: `~/bar-easy-release`.
Indha workflows server-la Node/npm deployment-ku. Docker deployment-ku image rebuild workflow thevai.

Local changes GitHub-ku push aagirukkanum. AWS `server/.env` correct production database-ku point aaganum.
Maintenance time-la deploy pannunga. Oru command fail aana next step-ku pogaama error resolve pannunga.

## 1. Basic deploy — existing menu preserve pannum

Code/UI changes deploy panna:

```bash
cd ~/bar-easy-release
git pull --ff-only && \
npm ci --include=dev && \
npm run db:backup && \
npm -w server run db:push && \
npm -w client run build
```

Success aanadhum keezha irukkura **App restart** step follow pannunga.
Indha workflow seed run pannaadhu; existing menu prices / stock settings preserve aagum.
`db:push` database schema update pannitu Prisma Client-um regenerate pannum.

## 2. Seed-oda deploy — old menu replace pannum

`menuData.js` / `foodData.js` changes database-la replace panna:

```bash
cd ~/bar-easy-release
git pull --ff-only && \
npm ci --include=dev && \
npm run db:backup && \
npm -w server run db:push && \
npm -w client run build && \
npm run db:menu:replace
```

Success aanadhum **App restart** step follow pannunga.

- Old `MenuItem` + `MenuCategory` records delete aagi new seed import aagum.
- Drinks + food rendu data-vum import aagum. Separate food seed thevai illa.
- Existing menu-la manually edited prices / stock settings replace aagum.
- Staff, tables, bookings, orders, bill history preserve aagum.
- Menu delete + insert ore transaction; seed insert fail aana menu changes rollback aagum.
- Unconfirmed-price items stock OFF-la irukkalaam; Admin → Menu-la review pannunga.

## 3. New client menu add — old menu preserve

`the_neighborhood_bar_menu (1).md` menu-ku additive importer ready. Changes GitHub-ku push pannadhum AWS-la:

```bash
cd ~/bar-easy-release
git pull --ff-only && \
npm ci --include=dev && \
npm run db:backup && \
npm -w server run db:push && \
npm -w client run build && \
npm run db:menu:add && \
pm2 restart bar-easy --update-env
```

102 candidate servings (food, beer, mocktails, soft beverages, tobacco). Existing normalized name + serving matches skip aagum, category different-aa irundhaalum. Plate / Serving equivalent-aa consider pannum. Existing prices, descriptions, stock, category settings and orders change aagaadhu. Repeat run duplicates create pannaadhu. Database-la manual renames/aliases irundha import-ku mun review pannunga; arbitrary aliases automatic-aa detect panna mudiyaadhu.

Pasta: Spaghetti / Penne × Vegetarian / Chicken / Seafood; sauces description-la irukku, waiter order note-la selection record pannalaam. Tobacco separate type; configured GST percentage apply aagum. Pack quantity source-la illaadhadhaala Serving label use pannirukku. `db:push` pudhu TOBACCO enum add pannum.

Indha workflow-ku `db:menu:replace` use panna vendaam. Base seed files unchanged; later replacement run pannina additive menu remove aagum, `db:menu:add` marubadiyum run pannanum.

## App restart (PM2)

AWS app PM2 process name: `bar-easy`. Build success aanadhum:

```bash
pm2 restart bar-easy --update-env
pm2 status
pm2 logs bar-easy --lines 50 --nostream
```

PM2-la `node-backend` process-um irukku; indha deployment-ku `bar-easy` mattum restart pannunga.

Restart mudinjadhum live site-la login, menu, waiter screen check pannunga. Browser refresh pannunga.
Old design therinja Ctrl + Shift + R use pannunga; phone-la incognito tab-la check pannunga.

## Git pull local-changes error vandha

Tracked changes + untracked files-ai save pannitu pull panna:

```bash
cd ~/bar-easy-release
git status --short
git stash push -u -m "AWS local changes before deploy"
git pull --ff-only
git stash list
```

Idhu saved local changes-ai running checkout-lendhu remove pannum; latest repository files use aagum.
Deployment-specific edits irundha stash-ai review panni thevaiyana changes reconcile pannunga.
Automatic-aa `git stash pop` panna vendaam; conflict varalaam.
Git-ignored `server/.env` file `stash -u`-la move aagaadhu.
Pull success aanadhum selected workflow-la `npm ci --include=dev`-lendhu continue pannunga.

## Backup / schema errors

### Apache 503 + Prisma Client did not initialize

`npm ci` generated Prisma Client-ai remove pannalaam. Adhukku apram `db:push` (generate-um pannum) allathu explicit `prisma generate` run pannama restart panna backend fail aagalaam.
Schema already updated irundha, recovery-ku:

```bash
cd ~/bar-easy-release
npx prisma generate --schema=server/prisma/schema.prisma && \
pm2 restart bar-easy --update-env
```

Backend configured port `5100`. Restart-ku apram verify pannunga:

```bash
curl --fail --show-error http://127.0.0.1:5100/api/health
curl --fail --show-error https://bareasy.oclocksoftware.info/api/health
```

Rendu response-layum `{"ok":true}` expect pannalaam. Local check fail aana `pm2 logs bar-easy --lines 50 --nostream` check pannunga. Local success, public fail aana Apache proxy configuration/logs check pannunga.
Indha recovery command database data/schema change pannaadhu; seed repeat panna thevai illa.

- `db:backup`-ku database server-oda compatible `pg_dump` + `pg_restore` installed irukkanum. Backup success aagama seed replace panna vendaam. Backup file-ai separate protected storage-kum copy pannunga.
- `Unknown argument sortOrder` vandha `npm -w server run db:push` success aanadhum seed retry pannunga.
- `db:push` data-loss warning kuduthaa stop panni schema changes review pannunga; blindly `--accept-data-loss` add panna vendaam.
- `db:fresh`, `prisma migrate reset`, full database `TRUNCATE` indha deploy workflows-ku thevai illa.

## SaaS portal and bar subdomains

The platform defaults to `sass.bareasy.oclocksoftware.info`. The original bar stays at
`bareasy.oclocksoftware.info`; newly onboarded bars use `<slug>.bareasy.oclocksoftware.info`.
If the original bar really uses `.innfo`, set `LEGACY_BAR_HOST` to that exact hostname.
Do not redirect bar subdomains to the original bar: routing and authentication depend on Host.

Set these environment variables on the API service:

```dotenv
SAAS_HOST=sass.bareasy.oclocksoftware.info
BAR_BASE_DOMAIN=bareasy.oclocksoftware.info
LEGACY_BAR_HOST=bareasy.oclocksoftware.info
COOKIE_SECURE=true
```

Point the original hostname and `*.bareasy.oclocksoftware.info` at the same service.
Configure TLS for **both** `bareasy.oclocksoftware.info` and `*.bareasy.oclocksoftware.info`
(the wildcard also covers `sass`). Forward the original `Host` header and Socket.IO upgrades.
An Nginx location inside the existing HTTPS server block can use:

```nginx
server_name bareasy.oclocksoftware.info *.bareasy.oclocksoftware.info;
# Keep the server's existing ssl_certificate / ssl_certificate_key configuration.
location / {
    proxy_pass http://127.0.0.1:4100;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
}
```

Before deploying updates, back up the **whole database** (all schemas), then run:

```bash
npm ci --include=dev
npm -w server run tenant:schema
npm -w server run db:push
npm -w server run tenant:sync
npm -w client run build
```

`tenant:sync` updates all onboarded bar schemas, including disabled bars, and aborts if Prisma
requires destructive changes. Never add `--accept-data-loss` to automate a failed deployment.
The Docker startup runs the same tenant synchronization before serving traffic.
The PostgreSQL application role needs permission to create schemas/tables in its database.
Each bar has its own schema; the original bar and platform catalogue remain in `public`.
There are no shared menus, staff accounts, bookings, or sales between bar schemas.

Create the first superadmin on the server without committing a password or entering it in shell history:

```bash
read -r -p 'Superadmin username: ' PLATFORM_ADMIN_USER
read -r -s -p 'Superadmin password (16+ characters, max 72 UTF-8 bytes): ' PLATFORM_ADMIN_PASSWORD
export PLATFORM_ADMIN_USER PLATFORM_ADMIN_PASSWORD
npm -w server run platform:admin
unset PLATFORM_ADMIN_USER PLATFORM_ADMIN_PASSWORD
```

This stores a bcrypt password hash and registers the existing bar in the portal if an active
manager exists. `MANAGER_NAME`, when provided, selects that existing manager. Running the
command again resets that superadmin's password and revokes their prior login tokens.
No default superadmin account or password is shipped.

In the portal, onboard a bar with its name, unique slug, optional logo, admin username and
4-digit PIN. New bars start empty: use **Access** to add
menu categories, dishes, waiters and tables through the existing manager screens. Configure
each bar's own UPI ID before accepting UPI payments; the original bar's payment details are
never reused for a new bar.

**Access** opens a new tab using a host-bound, single-use link valid for 60 seconds. The
resulting manager session lasts one hour. Neither the handoff nor actions made through that
superadmin session write bar audit logs, as requested. Normal staff/admin actions remain audited.
Disabling a bar rejects requests, disconnects its live clients, and invalidates its staff tokens
and outstanding Access links. Re-enabling requires staff to sign in again.

Run one API process for this deployment. Socket rooms are tenant-scoped; horizontal replicas
require a shared Socket.IO adapter and shared login-rate limiting before scaling out.

For a local browser preview using the built client and local API, set `SAAS_HOST=sass.localhost`,
`BAR_BASE_DOMAIN=bareasy.localhost`, `LEGACY_BAR_HOST=bareasy.localhost`, `BAR_DEV_PORT=4100`,
`PORT=4100`, and `COOKIE_SECURE=false` in the local server environment. Build the client,
start the API, and open `http://sass.localhost:4100`. New bar Access tabs use the same port.
`BAR_DEV_PORT` is ignored in production; production Access links always use HTTPS.

## Separate PWA installs for each bar

Each bar hostname serves its own `/manifest.webmanifest` using the name and logo saved
in the platform portal. Upload the correct logo under each bar before installing.
The server generates square PNG icons; bars without logos use their first letter.
Both `/` and `/staff/login` install the same app for that hostname, launching `/staff/login`.
Different bar hostnames install separately. Keep each hostname on HTTPS and preserve Host
through the reverse proxy, including manifest and `/api/pwa/icon/` requests.

For this PWA-only update, after committing and pushing the changes:

```bash
cd ~/bar-easy-release
git pull --ff-only && \
npm ci --include=dev && \
npx prisma generate --schema=server/prisma/schema.prisma && \
npm -w client run build && \
pm2 restart bar-easy --update-env
```

No database migration or menu seed is required for this change. The new `sharp` dependency
must be installed on the server (do not copy a different operating system's node_modules).
Check `/manifest.webmanifest` on each public bar URL for the correct name and open its icon
URLs. Then install each URL on a phone and check both icons launch their own bar login.
For an existing install still showing the old name/icon, remove that installed app and
install again from the correct bar URL. On iPhone, use Safari → Share → Add to Home Screen.
