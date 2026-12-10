import { createClient } from '@supabase/supabase-js';
import { readFileSync, existsSync } from 'fs';

function loadEnv() {
  const path = existsSync('.env.local') ? '.env.local' : '.env';
  if (!existsSync(path)) throw new Error('no .env.local');
  const env = {};
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const i = t.indexOf('=');
    if (i < 0) continue;
    env[t.slice(0, i).trim()] = t.slice(i + 1).trim();
  }
  return env;
}

const env = loadEnv();
const url = env.VITE_SUPABASE_URL.replace(/\/rest\/v1\/?$/i, '').replace(/\/$/, '');
const sb = createClient(url, env.VITE_SUPABASE_ANON_KEY);
const r = await sb.from('marketing_listings').select('id').limit(1);
console.log(JSON.stringify({ code: r.error?.code, message: r.error?.message, count: r.data?.length ?? 0 }));