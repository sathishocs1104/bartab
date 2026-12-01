import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Reset only a clearly named test database; support an isolated local test instance.
export default function setup() {
  const url = process.env.BARTAB_TEST_DATABASE_URL || 'postgresql://bartab:bartab@localhost:5433/bartab_test';
  if (!new URL(url).pathname.endsWith('_test')) throw new Error('Test database name must end in _test');
  execFileSync(process.execPath, [fileURLToPath(new URL('../../node_modules/prisma/build/index.js', import.meta.url)), 'db', 'push', '--force-reset', '--skip-generate', '--accept-data-loss'], {
    stdio: 'pipe',
    env: { ...process.env, DATABASE_URL: url },
  });
}
