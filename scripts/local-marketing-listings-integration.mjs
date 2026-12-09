#!/usr/bin/env node
/** LOCAL — marketing_listings draft schema (PR #28). */
import { createClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LOCAL_ANON_KEY, LOCAL_API_URL, LOCAL_SERVICE_ROLE_KEY } from './integration-env.mjs';

const dir = dirname(fileURLToPath(import.meta.url));
const suffix = randomBytes(3).toString('hex');

function applyDraft(name) {
  const sql = readFileSync(join(dir, '..', 'supabase/draft/sql', name), 'utf8');
  const r = spawnSync('docker', ['exec', '-i', 'supabase_db_nexestate-v2', 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1'], {
    input: sql,
    encoding: 'utf8',
  });
  return r.status === 0 ? null : r.stderr?.slice(0, 200);
}

async function main() {
  const results = {};
  const err1 = applyDraft('20261207120000_marketing_listings.sql');
  const err2 = applyDraft('20261208120000_marketing_listings_rls.sql');
  if (err1 && !String(err1).includes('already exists')) {
    console.log(JSON.stringify({ apply: err1 }, null, 2));
    process.exitCode = 1;
    return;
  }
  if (err2 && !String(err2).includes('already exists')) {
    console.log(JSON.stringify({ apply: err2 }, null, 2));
    process.exitCode = 1;
    return;
  }

  const admin = createClient(LOCAL_API_URL, LOCAL_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const pw = 'LocalTest!2026Aa';
  const email = `mkt-broker-${suffix}@test.local`;
  await createClient(LOCAL_API_URL, LOCAL_ANON_KEY).auth.signUp({
    email,
    password: pw,
    options: { data: { role: 'broker', full_name: 'Mkt Broker' } },
  });
  const broker = createClient(LOCAL_API_URL, LOCAL_ANON_KEY, { auth: { persistSession: false } });
  await broker.auth.signInWithPassword({ email, password: pw });
  const brokerId = (await broker.auth.getUser()).data.user?.id;

  const { data: prop } = await broker
    .from('properties')
    .insert({ title: 'Mkt', address: 'a', city: 'b', broker_id: brokerId, owner_id: brokerId, price: 1 })
    .select('id')
    .single();
  const { data: unit } = await admin
    .from('property_units')
    .insert({ property_id: prop.id, unit_number: `M-${suffix}`, unit_status: 'available' })
    .select('id')
    .single();

  const { data: draft, error: insErr } = await broker
    .from('marketing_listings')
    .insert({
      property_id: prop.id,
      unit_id: unit.id,
      listing_type: 'rent',
      title: 'יחידה לשכירות',
      lifecycle_status: 'draft',
      created_by: brokerId,
    })
    .select('id')
    .single();
  results.insert_draft = !insErr && draft?.id ? 'PASS' : `FAIL:${insErr?.message}`;

  const { error: pubErr } = await broker
    .from('marketing_listings')
    .update({ lifecycle_status: 'published', published_at: new Date().toISOString() })
    .eq('id', draft.id);
  results.publish = !pubErr ? 'PASS' : `FAIL:${pubErr.message}`;

  const { error: pauseErr } = await broker
    .from('marketing_listings')
    .update({ lifecycle_status: 'paused', paused_at: new Date().toISOString() })
    .eq('id', draft.id);
  results.pause = !pauseErr ? 'PASS' : `FAIL:${pauseErr.message}`;

  const buyer = createClient(LOCAL_API_URL, LOCAL_ANON_KEY);
  await buyer.auth.signUp({
    email: `mkt-buyer-${suffix}@test.local`,
    password: pw,
    options: { data: { role: 'buyer' } },
  });
  await buyer.auth.signInWithPassword({ email: `mkt-buyer-${suffix}@test.local`, password: pw });
  const { data: leak } = await buyer.from('marketing_listings').select('id').eq('id', draft.id);
  results.buyer_no_access_draft_paused = !leak?.length ? 'PASS' : 'FAIL:buyer_saw_listing';

  console.log(JSON.stringify({ label: 'LOCAL TESTED marketing', results }, null, 2));
  if (Object.values(results).some((v) => String(v).startsWith('FAIL'))) process.exitCode = 1;
}

main();