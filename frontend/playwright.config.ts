import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './e2e',
  workers: 1,
  timeout: 180000,
  expect: { timeout: 12000 },
  use: {
    baseURL: 'http://127.0.0.1:5184',
    viewport: { width: 1440, height: 960 },
    launchOptions: { executablePath: process.env.CHROME_PATH },
    screenshot: 'only-on-failure',
  },
})
