import { execSync } from 'node:child_process';

// Builds a clean schema in the separate bartab_test database before the suite runs.
export default function setup() {
  execSync('npx prisma db push --force-reset --skip-generate --accept-data-loss', {
    stdio: 'ignore',
    env: { ...process.env, DATABASE_URL: 'postgresql://bartab:bartab@localhost:5433/bartab_test' },
  });
}
