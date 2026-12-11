import { defineConfig, devices } from '@playwright/test';

/** Owner UAT mobile signing — chromium viewports + webkit. Local Supabase only. */
const LOCAL_URL = process.env.LOCAL_SUPABASE_URL || 'http://127.0.0.1:54421';
const LOCAL_ANON =
  process.env.LOCAL_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';

const widths = [320, 360, 390, 430] as const;

export default defineConfig({
  testDir: 'e2e-localdb',
  testMatch: /owner-uat-(signing-mobile|tabs-localization)\.spec\.ts/,
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  timeout: 240_000,
  use: {
    baseURL: 'http://localhost:4174',
    trace: 'retain-on-failure',
    screenshot: 'on',
    locale: 'he-IL',
  },
  outputDir: 'test-results/owner-uat-mobile',
  projects: [
    ...widths.map((w) => ({
      name: `chromium-${w}`,
      use: { viewport: { width: w, height: 844 } },
    })),
    {
      name: 'webkit-390',
      use: { ...devices['iPhone 12'], browserName: 'webkit' as const },
    },
  ],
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
      VITE_APP_URL: 'http://localhost:4174',
      VITE_QA_DEMO: '',
    },
  },
});