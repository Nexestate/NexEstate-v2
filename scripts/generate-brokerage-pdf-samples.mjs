#!/usr/bin/env node
/**
 * Six synthetic brokerage PDFs (preview) via local signing_links + generate-agreement-pdf Edge.
 */
import { createClient } from '@supabase/supabase-js';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { LOCAL_API_URL, LOCAL_ANON_KEY, LOCAL_SERVICE_ROLE_KEY } from './integration-env.mjs';

const DEALS = [
  { deal_type: 'sale', label: 'מכירה' },
  { deal_type: 'purchase', label: 'רכישה' },
  { deal_type: 'rent_out', label: 'השכרה' },
  { deal_type: 'rent_in', label: 'שכירות' },
  { deal_type: 'commercial', label: 'מסחרי' },
  { deal_type: 'custom', label: 'עסקה-מותאמת' },
];

const outDir = join(process.cwd(), 'docs', 'screenshots', 'phase8', 'pdf-samples');
mkdirSync(outDir, { recursive: true });

const suffix = randomBytes(2).toString('hex');
const admin = createClient(LOCAL_API_URL, LOCAL_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const email = `pdf-${suffix}@test.local`;
const pw = 'LocalTest!2026Aa';
const { data: auth } = await admin.auth.admin.createUser({ email, password: pw, email_confirm: true });
const brokerId = auth.user.id;
const client = createClient(LOCAL_API_URL, LOCAL_ANON_KEY);
await client.auth.signInWithPassword({ email, password: pw });

let failed = 0;
for (const deal of DEALS) {
  const token = `pdf-${deal.deal_type}-${suffix}`;
  const { data: link, error: insErr } = await client
    .from('signing_links')
    .insert({
      broker_id: brokerId,
      token,
      client_name: 'לקוח סינתטי',
      client_phone: '0500000000',
      client_email: `client-${suffix}@test.local`,
      deal_type: deal.deal_type,
      agreement_type: 'exclusive',
      property_description: `נכס לדוגמה — ${deal.label}`,
      exact_address: 'רחוב הבדיקה 1, תל אביב',
      show_address_before_signing: true,
      price: 1_250_000,
      commission_type: 'percentage',
      commission_percent: 2,
      valid_days: 30,
      hidden_details: JSON.stringify({
        vat_mode: 'excluding',
        wizard_version: 3,
        agreement_clauses: 'סעיף בדיקה 1 — תנאי תיווך סינתטי לבדיקת PDF.\nסעיף 2 — Hebrew RTL sample.',
      }),
      status: 'pending',
    })
    .select('id')
    .single();

  if (insErr || !link?.id) {
    console.log(`FAIL ${deal.deal_type} insert`, insErr?.message);
    failed += 1;
    continue;
  }

  const { data, error } = await client.functions.invoke('generate-agreement-pdf', {
    body: { signingLinkId: link.id, mode: 'preview', forceRegenerate: true },
  });

  const pdfUrl = data?.pdfUrl ?? data?.pdf_url;
  if (error || !pdfUrl) {
    console.log(`FAIL ${deal.deal_type} pdf`, error?.message ?? JSON.stringify(data));
    failed += 1;
    await admin.from('signing_links').delete().eq('id', link.id);
    continue;
  }

  const fetchUrl = pdfUrl.replace(/^https?:\/\/[^/]+/, LOCAL_API_URL);
  const res = await fetch(fetchUrl);
  if (!res.ok) {
    console.log(`FAIL ${deal.deal_type} download`, res.status);
    failed += 1;
    await admin.from('signing_links').delete().eq('id', link.id);
    continue;
  }

  const buf = Buffer.from(await res.arrayBuffer());
  const path = join(outDir, `brokerage-${deal.deal_type}-synthetic.pdf`);
  writeFileSync(path, buf);
  console.log(`PASS ${deal.deal_type} → ${path} (${buf.length} bytes)`);
  await admin.from('signing_links').delete().eq('id', link.id);
}

await admin.from('signing_links').delete().eq('broker_id', brokerId);
await admin.auth.admin.deleteUser(brokerId);
process.exit(failed ? 1 : 0);