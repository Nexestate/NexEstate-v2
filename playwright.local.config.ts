import { defineConfig } from '@playwright/test';

const LOCAL_URL = process.env.LOCAL_SUPABASE_URL || 'http://127.0.0.1:54421';
const LOCAL_ANON =
  process.env.LOCAL_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';

/** Supabase Local — requires `supabase start` + PR #37 migration applied. */
export default defineConfig({
  testDir: 'e2e',
  testMatch: /.*-local\.spec\.ts/,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90_000,
  use: {
    baseURL: 'http://localhost:4173',
    locale: 'he-IL',
  },
  projects: [{ name: 'local-desktop', use: { viewport: { width: 1280, height: 800 } } }],
  webServer: {
    command: 'node scripts/build-local-e2e.mjs && npm run preview -- --host localhost --port 4173',
    url: 'http://localhost:4173',
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      ...process.env,
      VITE_SUPABASE_URL: LOCAL_URL,
      VITE_SUPABASE_ANON_KEY: LOCAL_ANON,
      VITE_MARKETING_LISTINGS_DB: process.env.VITE_MARKETING_LISTINGS_DB || '',
    },
  },
});