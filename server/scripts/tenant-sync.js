// Additive schema updates for every onboarded bar. Never accepts data loss.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { platformDb, tenantDb } from '../src/db.js';
import { migrateLegacyPrinterIfNeeded } from '../src/services/printerService.js';
const run = promisify(execFile);
const root = fileURLToPath(new URL('../', import.meta.url));
const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'bareasy-sync-'));
try {
  const schema = (await fs.readFile(path.join(root, 'prisma/schema.prisma'), 'utf8')).split('// PLATFORM MODELS')[0];
  const target = path.join(temp, 'schema.prisma');
  await fs.writeFile(target, schema);
  for (const bar of await platformDb.bar.findMany({ where: { schemaName: { not: 'public' } } })) {
    const url = new URL(process.env.DATABASE_URL);
    url.searchParams.set('schema', bar.schemaName);
    await run(process.execPath, [path.join(root, '../node_modules/prisma/build/index.js'), 'db', 'push', '--schema', target, '--skip-generate'], { env: { ...process.env, DATABASE_URL: url.toString() }, maxBuffer: 1024 * 1024 });
    await migrateLegacyPrinterIfNeeded(tenantDb(bar.schemaName));
    console.log(`Schema updated: ${bar.slug}`);
  }
} catch (error) { console.error('Tenant schema update failed. Deployment must stop.', error.stderr || error.message); process.exitCode = 1; }
finally { await fs.rm(temp, { recursive: true, force: true }); await platformDb.$disconnect(); }
