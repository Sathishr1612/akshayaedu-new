import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
  testDir: './preview', timeout: 60_000, workers: 1, reporter: [['list']],
  use: { baseURL: 'http://localhost:4200' },
  webServer: { command: 'node static-prefix.mjs ../preview /akshayaedu-new/preview 4200', url: 'http://localhost:4200/akshayaedu-new/preview/', reuseExistingServer: true },
  projects: [{ name: 'desktop-chrome', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } }, { name: 'iphone-webkit', use: { ...devices['iPhone 13'] } }, { name: 'android-pixel', use: { ...devices['Pixel 5'] } }],
});
