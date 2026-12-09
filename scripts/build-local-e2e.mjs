#!/usr/bin/env node
/** Vite bakes env at build time — use before `preview` for Playwright local Supabase. */
import { execSync } from 'node:child_process';

const env = {
  ...process.env,
  VITE_SUPABASE_URL: process.env.LOCAL_SUPABASE_URL || process.env.VITE_SUPABASE_URL || 'http://127.0.0.1:54421',
  VITE_SUPABASE_ANON_KEY:
    process.env.LOCAL_SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0',
};

execSync('npm run build', { stdio: 'inherit', env, shell: true });