import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globalSetup: './tests/globalSetup.js',
    env: {
      DATABASE_URL: process.env.BARTAB_TEST_DATABASE_URL || 'postgresql://bartab:bartab@localhost:5433/bartab_test',
      JWT_SECRET: 'test-secret',
      NODE_ENV: 'test',
      ALLOW_STAFF_SCAN: 'false', // tests must exercise the real guard even though dev .env turns it on
    },
    fileParallelism: false,
    testTimeout: 20000,
  },
});
