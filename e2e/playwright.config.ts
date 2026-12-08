import { defineConfig, devices } from '@playwright/test';

// Runs the REAL portal build in a browser against a MOCKED Supabase API (see tests/mock.ts).
// This verifies layout, routing and UI flows; it does not verify the real backend.
export default defineConfig({
  testDir: './tests',
  timeout: 30_000,
  fullyParallel: true,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:4173', trace: 'retain-on-failure' },
  webServer: {
    // Builds the combined site exactly as production does, then serves it with Cloudflare-style _redirects.
    command: 'node ../scripts/build-site.mjs && node static-server.mjs 4173',
    url: 'http://localhost:4173/portal/login',
    reuseExistingServer: false,
    timeout: 240_000,
    env: { VITE_SUPABASE_URL: 'http://localhost:54321', VITE_SUPABASE_ANON_KEY: 'test-anon-key', VITE_APP_URL: 'http://localhost:4173' },
  },
  projects: [
    { name: 'desktop-chrome', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'tablet', use: { ...devices['iPad (gen 7)'], defaultBrowserType: 'chromium' } },
    { name: 'android-pixel', use: { ...devices['Pixel 5'] } },
    { name: 'iphone-webkit', use: { ...devices['iPhone 13'] } },
  ],
});
