import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    setupFiles: ['./tests/setup.js'],
    env: { NODE_ENV: 'test', JWT_SECRET: 'test-secret' },
    // Each test file gets its own in-memory MongoDB; run files one after another.
    fileParallelism: false,
    hookTimeout: 120_000, // first run downloads the MongoDB binary
    testTimeout: 20_000,
  },
});
