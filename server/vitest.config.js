import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globalSetup: './tests/globalSetup.js',
    env: {
      DATABASE_URL: 'postgresql://bartab:bartab@localhost:5433/bartab_test',
      JWT_SECRET: 'test-secret',
      NODE_ENV: 'test',
    },
    fileParallelism: false,
    testTimeout: 20000,
  },
});
