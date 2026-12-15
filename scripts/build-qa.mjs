import { execSync } from 'node:child_process';

/** QA artifact: demo auth/data only — never bake production Supabase into the bundle. */
const env = {
  ...process.env,
  VITE_QA_DEMO: 'true',
  VITE_SUPABASE_URL: '',
  VITE_SUPABASE_ANON_KEY: '',
};

const steps = [
  'tsc -b',
  'vite build',
  'node scripts/generate-public-route-html.mjs',
  'node scripts/clean-dynamic-seo-dist.mjs',
  'node scripts/verify-dist-production-seo.mjs',
];

for (const cmd of steps) {
  execSync(cmd, { stdio: 'inherit', env, shell: true });
}