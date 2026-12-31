import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  timeout: 60_000,
  globalSetup: './e2e/bundle.ts',
  use: { channel: 'chrome', locale: 'en-US', viewport: { width: 1440, height: 900 }, launchOptions: { args: ['--enable-unsafe-swiftshader'] } },
})
