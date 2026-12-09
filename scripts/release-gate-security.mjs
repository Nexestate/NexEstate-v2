#!/usr/bin/env node
/**
 * Release gate: behavioral security checks (local demo keys or prod anon from env).
 * Set NEXESTATE_ANON_KEY for prod REST probes (never log the key).
 */
const SUPABASE_URL = process.env.NEXESTATE_SUPABASE_URL || process.env.VITE_SUPABASE_URL || 'https://ynpdtbgmbunntckqmcaf.supabase.co';
const ANON = process.env.NEXESTATE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';

const fakeUuid = '00000000-0000-4000-8000-000000000001';

async function rest(path, { method = 'GET', body, headers = {} } = {}) {
  const h = { apikey: ANON, Authorization: `Bearer ${ANON}`, ...headers };
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method,
    headers: h,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  const text = await res.text();
  let rows = [];
  try {
    rows = text ? JSON.parse(text) : [];
  } catch {
    /* */
  }
  return { status: res.status, rows, text: text.slice(0, 200) };
}

async function main() {
  if (!ANON) {
    console.error('SKIP: set NEXESTATE_ANON_KEY or VITE_SUPABASE_ANON_KEY for REST probes');
    process.exit(2);
  }

  let fail = 0;

  const priv = await rest(`properties?select=id&id=eq.${fakeUuid}`);
  const hiddenOk =
    (priv.status === 200 && Array.isArray(priv.rows) && priv.rows.length === 0) ||
    priv.status === 406;
  console.log(
    hiddenOk
      ? 'PASS anon cannot read fake property UUID'
      : `FAIL anon property probe status=${priv.status} (check NEXESTATE_ANON_KEY)`,
  );
  if (!hiddenOk) {
    if (priv.status === 401) {
      console.error('Hint: use production publishable anon key from Supabase Dashboard');
    }
    fail++;
  }

  const pubTry = await rest(
    'properties?select=id&visibility=eq.private&limit=1',
  );
  const noPrivateLeak =
    pubTry.status === 200 && Array.isArray(pubTry.rows) && pubTry.rows.length === 0;
  console.log(
    noPrivateLeak
      ? 'PASS anon list private visibility empty'
      : `FAIL anon may see private rows (${pubTry.rows?.length})`,
  );
  if (!noPrivateLeak) fail++;

  const signing = await rest('signing_links?select=id&limit=1');
  const signingOk =
    (signing.status === 200 && Array.isArray(signing.rows) && signing.rows.length === 0) || signing.status === 401;
  console.log(
    signingOk ? 'PASS anon signing_links not enumerable' : `FAIL signing_links anon status=${signing.status}`,
  );
  if (!signingOk) fail++;

  process.exit(fail ? 1 : 0);
}

main();