import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  forbidOnly: Boolean(process.env.CI),
  use: { trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'pnpm --filter @ab-test/api start',
      url: 'http://localhost:4100/health',
      reuseExistingServer: false,
      timeout: 20_000,
    },
    {
      command: 'pnpm --filter @ab-test/dashboard start',
      url: 'http://localhost:3100',
      reuseExistingServer: false,
      timeout: 20_000,
    },
    {
      command: 'pnpm --filter @ab-test/demo start',
      url: 'http://localhost:3101',
      reuseExistingServer: false,
      timeout: 20_000,
    },
  ],
});
