import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { rawTessdataGzipPlugin } from './vite.rawTessdata.mjs';

export default defineConfig({
  plugins: [react(), tailwindcss(), rawTessdataGzipPlugin()],
  test: {
    include: ['src/**/*.{test,spec}.{ts,tsx}', 'scripts/lib/**/*.test.mjs'],
    exclude: ['**/node_modules/**', '**/dist/**', 'e2e/**', 'e2e-localdb/**'],
    // Unit tests must never reach a real Supabase project, even when .env.local points at production.
    env: { VITE_QA_DEMO: 'true', VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' },
    setupFiles: ['src/test/nodePolyfills.ts'],
  },
});
