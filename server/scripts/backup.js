import { spawnSync } from 'node:child_process';
import { mkdirSync, chmodSync, renameSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
const url = new URL(process.env.DATABASE_URL);
const directory = resolve(process.env.BARTAB_BACKUP_DIR || '../backups');
mkdirSync(directory, { recursive: true, mode: 0o700 });
const file = resolve(directory, `bartab-${new Date().toISOString().replace(/[:.]/g, '-')}.dump`);
const temporary = `${file}.partial`;
const env = { ...process.env, PGHOST: url.hostname, PGPORT: url.port || '5432', PGUSER: decodeURIComponent(url.username), PGPASSWORD: decodeURIComponent(url.password), PGDATABASE: decodeURIComponent(url.pathname.slice(1)), PGCONNECT_TIMEOUT: '10', ...(url.searchParams.has('sslmode') ? { PGSSLMODE: url.searchParams.get('sslmode') } : {}) };
// Avoid exposing credentials in process arguments; restrictive permissions also cover the partial file.
process.umask(0o077);
const dump = spawnSync('pg_dump', ['--format=custom', '--no-owner', '--no-acl', '--file', temporary], { env, encoding: 'utf8' });
if (dump.error || dump.status !== 0) {
  rmSync(temporary, { force: true });
  console.error('Backup failed. Check database connectivity and that pg_dump matches the server version.');
  process.exit(1);
}
const verify = spawnSync('pg_restore', ['--list', temporary], { encoding: 'utf8' });
if (verify.error || verify.status !== 0) {
  rmSync(temporary, { force: true });
  console.error('Backup archive validation failed.');
  process.exit(1);
}
chmodSync(temporary, 0o600);
renameSync(temporary, file);
console.log(`Backup saved and archive verified: ${file}`);
