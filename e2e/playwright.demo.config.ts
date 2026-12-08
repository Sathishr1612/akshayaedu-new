import { defineConfig, devices } from '@playwright/test';

// Runs the customer DEMO (dev server, --mode demo) in desktop and mobile browsers. No backend is involved.
export default defineConfig({
  testDir: './demo',
  timeout: 60_000,
  workers: 1,                       // one shared dev server; each test resets the demo data
  reporter: [['list']],
  use: { baseURL: 'http://localhost:5180', trace: 'retain-on-failure' },
  webServer: { command: 'npm --prefix ../portal exec vite -- --mode demo', url: 'http://localhost:5180/portal/login', reuseExistingServer: true, timeout: 120_000 },
  projects: [
    { name: 'desktop-chrome', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'android-pixel', use: { ...devices['Pixel 5'] } },
  ],
});
