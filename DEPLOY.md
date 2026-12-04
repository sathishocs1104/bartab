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
