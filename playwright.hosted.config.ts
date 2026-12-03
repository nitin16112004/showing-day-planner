import { defineConfig, devices } from '@playwright/test';

const baseURL = process.env.HOSTED_APP_URL;
if (!baseURL || !baseURL.startsWith('https://')) {
  throw new Error('Set HOSTED_APP_URL to the public HTTPS production URL.');
}

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: '**/*.hosted.spec.ts',
  workers: 1,
  use: { ...devices['Desktop Chrome'], baseURL, channel: process.env.PLAYWRIGHT_CHANNEL },
});
