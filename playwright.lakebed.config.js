// The hosted version, run by a real Lakebed server on this machine. See lakebed-tests/.
import { defineConfig } from '@playwright/test';
import base from './playwright.config.js';
import { OWNER_ID, PORT } from './lakebed-tests/server.js';

export default defineConfig({
  ...base,
  testDir: 'lakebed-tests',
  outputDir: 'test-results-lakebed', // apart from the other tests', so both can run at once
  workers: 1, // the tests share one account
  timeout: 30_000,
  expect: { timeout: 10_000 },
  webServer: {
    command: `node scripts/lakebed-test-server.mjs ${PORT} ${OWNER_ID}`,
    url: `http://localhost:${PORT}`,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 5_000 }, // so it can remove its copy
  },
});
