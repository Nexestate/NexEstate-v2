import { defineConfig } from '@playwright/test';

/**
 * UI→DB tests against Supabase Local only (127.0.0.1:54421). Never points at production.
 * Run: npx playwright test -c playwright.localdb.config.ts
 */
process.env.VITE_ENABLE_MARKETING_VIDEO = 'true';
process.env.VITE_ENABLE_PROPERTY_REELS = 'true';

const LOCAL_URL = process.env.LOCAL_SUPABASE_URL || 'http://127.0.0.1:54421';
const LOCAL_ANON =
  process.env.LOCAL_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';

if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(LOCAL_URL)) {
  throw new Error(`playwright.localdb.config.ts refuses non-local Supabase URL: ${LOCAL_URL}`);
}

export default defineConfig({
  testDir: 'e2e-localdb',
  testIgnore: /marketing-wizard-novideo\.spec\.ts/,
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  timeout: 120_000,
  use: {
    baseURL: 'http://localhost:4174',
    trace: 'retain-on-failure',
    screenshot: 'on',
    locale: 'he-IL',
    viewport: { width: 1280, height: 860 },
  },
  outputDir: 'test-results/localdb',
  webServer: {
    command: 'npx vite build --outDir dist-localdb && npx vite preview --outDir dist-localdb --host localhost --port 4174',
    url: 'http://localhost:4174',
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      ...process.env,
      VITE_SUPABASE_URL: LOCAL_URL,
      VITE_SUPABASE_ANON_KEY: LOCAL_ANON,
      VITE_ENABLE_MARKETING_LISTING_DRAFT: 'true',
      VITE_ENABLE_MARKETING_VIDEO: 'true',
      VITE_ENABLE_PROPERTY_REELS: 'true',
      VITE_ENABLE_VIDEO_STUDIO: 'true',
      VITE_ENABLE_FINANCE_LEDGER: 'true',
      VITE_APP_URL: 'http://localhost:4174',
      VITE_QA_DEMO: '',
    },
  },
});
