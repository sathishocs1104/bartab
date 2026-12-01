import { spawnSync } from 'node:child_process';

if (process.env.BARTAB_CONFIRM_ERASE !== 'ERASE_ALL_DATA' || process.env.NODE_ENV === 'production') {
  console.error('Database reset blocked. Back up first. For a deliberate non-production reset, set BARTAB_CONFIRM_ERASE=ERASE_ALL_DATA.');
  process.exit(1);
}
for (const args of [['prisma', 'db', 'push', '--force-reset', '--skip-generate'], ['prisma', 'generate']]) {
  const result = spawnSync('npx', args, { stdio: 'inherit' });
  if (result.error || result.status !== 0) process.exit(1);
}
const seed = spawnSync(process.execPath, ['prisma/seed.js'], { stdio: 'inherit' });
process.exit(seed.status ?? 1);
