import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  outputDir: '.playwright',
  reporter: 'list',
  // the Chrome that's already on the machine
  use: { channel: 'chrome', trace: 'retain-on-failure' },
})
