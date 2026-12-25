import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'apps/web/tes', testMatch: '*.layar.ts', timeout: 60_000, reporter: 'list',
  use: { baseURL: 'http://localhost:3100', locale: 'id-ID', timezoneId: 'Asia/Jakarta', launchOptions: { executablePath: process.env.CHROMIUM } },
  webServer: { command: 'npm run -s build && npm run -s db && PORT=3100 npm start', url: 'http://localhost:3100/app/', reuseExistingServer: false, timeout: 120_000 },
  workers: 4, fullyParallel: true,
  projects: [{ name: 'hp', use: { ...devices['Pixel 7'] } }, { name: 'laptop', use: { viewport: { width: 1280, height: 760 } } }],
});
