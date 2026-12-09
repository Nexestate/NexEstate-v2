#!/usr/bin/env node
/**
 * Local-only: Hebrew signing + PDF generation + regenerate + idempotency.
 * Requires Supabase Local, signed-contracts bucket, `supabase functions serve`.
 */
import { createClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';
import { LOCAL_API_URL, LOCAL_ANON_KEY, LOCAL_SERVICE_ROLE_KEY } from './integration-env.mjs';

if (!/127\.0\.0\.1|localhost/.test(LOCAL_API_URL)) {
  console.error('Refusing to run against non-local URL');
  process.exit(1);
}

const suffix = randomBytes(4).toString('hex');
const pw = 'LocalTest!2026Aa';
const admin = createClient(LOCAL_API_URL, LOCAL_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const anon = createClient(LOCAL_API_URL, LOCAL_ANON_KEY, { auth: { persistSession: false } });
const results = {};
const check = (name, ok, detail = '') => {
  results[name] = ok ? 'PASS' : `FAIL ${detail}`;
};

const png1x1 =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

async function brokerClient() {
  const email = `sign-broker-${suffix}@test.local`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: pw,
    email_confirm: true,
    user_metadata: { full_name: 'מתווך בדיקה', role: 'broker' },
  });
  if (error) throw error;
  const client = createClient(LOCAL_API_URL, LOCAL_ANON_KEY, { auth: { persistSession: false } });
  const si = await client.auth.signInWithPassword({ email, password: pw });
  if (si.error) throw si.error;
  return { id: data.user.id, client, token: si.data.session.access_token };
}

async function invoke(fn, body, userToken) {
  const res = await fetch(`${LOCAL_API_URL}/functions/v1/${fn}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${userToken}`,
      apikey: LOCAL_ANON_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

async function run() {
  const b = await brokerClient();
  const token = `tok-${suffix}-${randomBytes(8).toString('hex')}`;
  const hebrewName = 'יוסי כהן';
  const hebrewAddr = 'רחוב הרצל 12 תל אביב';

  const { data: link, error: insErr } = await admin
    .from('signing_links')
    .insert({
      token,
      broker_id: b.id,
      client_name: hebrewName,
      client_phone: '0501234567',
      client_email: `signer-${suffix}@test.local`,
      agreement_type: 'mediation',
      deal_type: 'rent',
      property_description: 'דירת 3 חדרים',
      exact_address: hebrewAddr,
      broker_name: 'מתווך בדיקה',
      custom_agreement_text: 'תנאי הסכם בעברית: השוכר מאשר את תנאי השכירות.',
      status: 'pending',
      expires_at: new Date(Date.now() + 86400000).toISOString(),
    })
    .select('id, signature_data')
    .single();
  if (insErr) throw insErr;

  const complete = await invoke(
    'complete-signing',
    {
      token,
      client_name: hebrewName,
      client_phone: '0501234567',
      client_email: `signer-${suffix}@test.local`,
      signature_data: png1x1,
      signer_address: hebrewAddr,
    },
    b.token,
  );
  check('complete_hebrew_200', complete.status === 200, String(complete.status));
  check('signature_saved_flag', complete.body.signature_saved === true);
  check('pdf_status_ready', complete.body.data?.pdf_status === 'ready', JSON.stringify(complete.body.data));
  const pdfUrl1 = complete.body.data?.pdf_url;
  check('pdf_url_present', typeof pdfUrl1 === 'string' && pdfUrl1.length > 10);

  const { data: after1 } = await admin.from('signing_links').select('status, pdf_url, signature_data, pdf_generation_status').eq('id', link.id).single();
  check('row_signed', after1?.status === 'signed');
  check('signature_preserved', !!(after1?.signature_data?.image));

  const dup = await invoke(
    'complete-signing',
    {
      token,
      client_name: hebrewName,
      client_phone: '0501234567',
      signature_data: png1x1,
    },
    b.token,
  );
  check('duplicate_not_400', dup.status === 200, String(dup.status));
  check('duplicate_signature_saved', dup.body.signature_saved === true && dup.body.already_signed === true);

  const regen = await invoke('generate-agreement-pdf', { token, forceRegenerate: true }, b.token);
  check('regenerate_ok', regen.status === 200 && regen.body.success, JSON.stringify(regen.body));
  const pdfUrl2 = regen.body.pdfUrl;
  check('regenerate_has_url', !!pdfUrl2);

  const sigBefore = JSON.stringify(after1?.signature_data);
  const { data: afterRegen } = await admin.from('signing_links').select('signature_data').eq('id', link.id).single();
  check('signature_unchanged_after_regen', JSON.stringify(afterRegen?.signature_data) === sigBefore);

  const noForce = await invoke('generate-agreement-pdf', { token }, b.token);
  check('no_force_unchanged', noForce.body.pdfStatus === 'unchanged' || noForce.body.created === false, JSON.stringify(noForce.body));

  // Unsigned link cannot generate PDF
  const token2 = `tok2-${suffix}`;
  await admin.from('signing_links').insert({
    token: token2,
    broker_id: b.id,
    client_name: 'x',
    client_phone: '050',
    status: 'pending',
    expires_at: new Date(Date.now() + 86400000).toISOString(),
  });
  const early = await invoke('generate-agreement-pdf', { token: token2 }, b.token);
  check('unsigned_pdf_blocked', early.status === 400);

  if (process.env.SAVE_SAMPLE_PDF) {
    const { data: blob, error: dlErr } = await admin.storage
      .from('signed-contracts')
      .download(`${b.id}/${link.id}.pdf`);
    if (!dlErr && blob) {
      const { writeFileSync, mkdirSync } = await import('node:fs');
      const { dirname } = await import('node:path');
      const out = process.env.SAVE_SAMPLE_PDF;
      mkdirSync(dirname(out), { recursive: true });
      writeFileSync(out, Buffer.from(await blob.arrayBuffer()));
      console.log('SAVED_SAMPLE', out);
    }
  }

  await admin.storage.from('signed-contracts').remove([`${b.id}/${link.id}.pdf`]);
  await admin.from('signing_links').delete().eq('id', link.id);
  await admin.from('signing_links').delete().eq('token', token2);
  await admin.auth.admin.deleteUser(b.id);
}

run()
  .then(() => {
    const failed = Object.entries(results).filter(([, v]) => v !== 'PASS');
    for (const [k, v] of Object.entries(results)) console.log(`${v === 'PASS' ? 'PASS' : 'FAIL'}  ${k}${v === 'PASS' ? '' : `  ${v}`}`);
    console.log(`\n${Object.keys(results).length - failed.length}/${Object.keys(results).length} PASS`);
    process.exit(failed.length ? 1 : 0);
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });