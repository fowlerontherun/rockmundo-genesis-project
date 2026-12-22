import { defineConfig } from '@playwright/test';

// Run after a production build for the selected UI flag, using the same local
// Supabase URL as the workflow. Vite dev mode bypasses the real width gate.
export default defineConfig({
  testDir: './tests/ui-v2',
  timeout: 45_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  use: {
    baseURL: 'http://127.0.0.1:4173',
    browserName: 'chromium',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: false,
    timeout: 60_000,
  },
  outputDir: 'test-results/ui-v2',
});
