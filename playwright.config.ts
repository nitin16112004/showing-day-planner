import { defineConfig, devices } from '@playwright/test';

const port = 3177;
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: '**/*.mocked.spec.ts',
  fullyParallel: true,
  workers: 2,
  use: {
    ...devices['Desktop Chrome'],
    baseURL,
    channel: process.env.PLAYWRIGHT_CHANNEL,
    timezoneId: 'Asia/Kolkata',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `npm run ${process.env.PLAYWRIGHT_USE_BUILD === '1' ? 'start' : 'dev'} -- --hostname 127.0.0.1 --port ${port}`,
    env: { NEXT_TELEMETRY_DISABLED: '1' },
    url: baseURL,
    timeout: 120_000,
    reuseExistingServer: false,
  },
});
