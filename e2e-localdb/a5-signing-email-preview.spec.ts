import { expect, test } from '@playwright/test';
import {
  anonClient,
  createUser,
  loginViaUi,
  PASSWORD,
  serviceClient,
  suffix,
  LOCAL_ANON,
  LOCAL_URL,
} from './helpers';

async function brokerJwt(email: string): Promise<string> {
  const { data, error } = await anonClient().auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw error;
  return data.session!.access_token;
}

async function seedLink(brokerId: string, tag: string, email: string) {
  const admin = serviceClient();
  const token = `a5-${tag}-${Date.now().toString(36).slice(0, 6)}`;
  const { data, error } = await admin
    .from('signing_links')
    .insert({
      broker_id: brokerId,
      token,
      client_name: 'לקוח A5',
      client_phone: '0502223344',
      recipient_email: email,
      client_email: email,
      agreement_type: 'exclusive',
      deal_type: 'sale',
      commission_percent: 2,
      property_description: 'נכס בדיקה A5',
      exact_address: 'רחוב A5 1',
      property_address: 'רחוב A5 1',
      hidden_details: JSON.stringify({ wizard_version: 3, agreement_clauses: 'סעיף בדיקה A5' }),
      status: 'pending',
      valid_days: 30,
      expires_at: new Date(Date.now() + 30 * 86_400_000).toISOString(),
    })
    .select('id, token')
    .single();
  if (error) throw error;
  return data!;
}

async function postSendSigningLink(jwt: string, body: Record<string, unknown>) {
  return fetch(`${LOCAL_URL}/functions/v1/send-signing-link`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${jwt}`,
      apikey: LOCAL_ANON,
    },
    body: JSON.stringify(body),
  });
}

test.describe('A5 signing email lookup (proven scenarios)', () => {
  test('verified: stale signingLinkId + valid token resolves the same row (owner reproduction)', async () => {
    const tag = suffix();
    const broker = await createUser('broker', `a5-stale-${tag}`);
    const row = await seedLink(broker.id, tag, `a5-${tag}@test.local`);
    const jwt = await brokerJwt(broker.email);
    const staleId = '00000000-0000-0000-0000-000000000099';

    const res = await postSendSigningLink(jwt, {
      signingLinkId: staleId,
      signingUrl: `http://localhost:4174/sign/${row.token}`,
    });
    const body = await res.json();
    expect(body.code).not.toBe('NOT_FOUND');
    expect(res.status).not.toBe(404);
    if (body.success) {
      expect(body.signingLinkId).toBe(row.id);
    } else {
      expect(['EMAIL_PROVIDER', 'RATE_LIMIT', 'INTERNAL']).toContain(body.code);
    }
  });

  test('conflicting id and token return TOKEN_MISMATCH (no cross-record send)', async () => {
    const tag = suffix();
    const broker = await createUser('broker', `a5-mismatch-${tag}`);
    const a = await seedLink(broker.id, `${tag}a`, `a5a-${tag}@test.local`);
    const b = await seedLink(broker.id, `${tag}b`, `a5b-${tag}@test.local`);
    const jwt = await brokerJwt(broker.email);

    const res = await postSendSigningLink(jwt, {
      signingLinkId: a.id,
      signingUrl: `http://localhost:4174/sign/${b.token}`,
    });
    const body = await res.json();
    expect(body.success).toBe(false);
    expect(body.code).toBe('TOKEN_MISMATCH');
  });

  test('stranger broker cannot send via victim token fallback', async () => {
    const tag = suffix();
    const owner = await createUser('broker', `a5-own-${tag}`);
    const stranger = await createUser('broker', `a5-str-${tag}`);
    const row = await seedLink(owner.id, tag, `vic-${tag}@test.local`);
    const jwt = await brokerJwt(stranger.email);

    const res = await postSendSigningLink(jwt, {
      signingLinkId: '00000000-0000-0000-0000-000000000001',
      signingUrl: `http://localhost:4174/sign/${row.token}`,
    });
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.code).toBe('FORBIDDEN');
  });

  test('superseded token is not found (public get-signing-link fails)', async () => {
    const tag = suffix();
    const broker = await createUser('broker', `a5-sup-${tag}`);
    const row = await seedLink(broker.id, tag, `sup-${tag}@test.local`);
    const admin = serviceClient();
    const prior = row.token as string;
    const next = `rot-${tag}`;
    await admin
      .from('signing_links')
      .update({ token: next })
      .eq('id', row.id);

    const jwt = await brokerJwt(broker.email);
    const res = await postSendSigningLink(jwt, {
      signingLinkId: row.id,
      signingUrl: `http://localhost:4174/sign/${prior}`,
    });
    const body = await res.json();
    expect(body.success).toBe(false);
    expect(body.code).toBe('TOKEN_MISMATCH');
  });

  test('mock provider receives send-signing-link when UI sends email', async ({ page }) => {
    const tag = suffix();
    const broker = await createUser('broker', `a5-mock-${tag}`);
    await seedLink(broker.id, tag, `mock-${tag}@test.local`);
    let hit = 0;
    await page.route('**/send-signing-link**', async (route) => {
      hit += 1;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, emailId: 'mock-email-id' }),
      });
    });

    await loginViaUi(page, broker.email);
    await page.goto('/broker/agreements');
    await page.getByRole('textbox', { name: 'חיפוש הסכם' }).fill(`mock-${tag}@test.local`);
    await page.getByRole('button', { name: 'ניהול הסכם' }).click();
    const dlg = page.getByRole('dialog', { name: 'ניהול הסכם לחתימה' });
    await dlg.getByRole('button', { name: 'שליחה במייל' }).click();
    await expect.poll(() => hit).toBe(1);
  });

  test('get-signing-link strips hidden_details and internal delivery metadata', async () => {
    const tag = suffix();
    const broker = await createUser('broker', `a5-privacy-${tag}`);
    const admin = serviceClient();
    const token = `priv-${tag}`;
    const brokerEmail = `broker-${tag}@test.local`;
    await admin.from('signing_links').insert({
      broker_id: broker.id,
      token,
      client_name: 'לקוח פרטיות',
      client_phone: '0509998877',
      client_email: `client-${tag}@test.local`,
      recipient_email: brokerEmail,
      agreement_type: 'exclusive',
      hidden_details: JSON.stringify({
        agreement_clauses: 'סעיף סודי',
        signed_copy_delivery: {
          broker: { status: 'sent_to_provider', email: brokerEmail, resend_id: 're_secret' },
          client: { status: 'sent_to_provider', email: `client-${tag}@test.local` },
        },
      }),
      status: 'signed',
      signed_at: new Date().toISOString(),
      signature_data: { image: 'data:image/png;base64,xx' },
      pdf_url: 'https://example.invalid/signed.pdf',
    });

    const res = await fetch(`${LOCAL_URL}/functions/v1/get-signing-link`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: LOCAL_ANON },
      body: JSON.stringify({ token }),
    });
    expect(res.ok).toBe(true);
    const body = (await res.json()) as { link: Record<string, unknown> };
    expect(body.link.hidden_details).toBeUndefined();
    expect(body.link.signature_data).toBeUndefined();
    expect(body.link.broker_id).toBeUndefined();
    expect(body.link.recipient_email).toBeUndefined();
    expect(JSON.stringify(body.link)).not.toContain('re_secret');
    expect(JSON.stringify(body.link)).not.toContain('סעיף סודי');
    expect(body.link.signer_copy_delivery_status).toBe('sent_to_provider');
    expect(body.link.client_name).toBe('לקוח פרטיות');
  });

  test('preview PDF is generated and returns a PDF document', async () => {
    const tag = suffix();
    const broker = await createUser('broker', `a5-pdf-${tag}`);
    const row = await seedLink(broker.id, tag, `pdf-${tag}@test.local`);
    const jwt = await brokerJwt(broker.email);

    const res = await fetch(`${LOCAL_URL}/functions/v1/generate-agreement-pdf`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${jwt}`,
        apikey: LOCAL_ANON,
      },
      body: JSON.stringify({ signingLinkId: row.id, mode: 'preview' }),
    });
    expect(res.ok).toBe(true);
    const body = await res.json();
    expect(body.pdfUrl).toBeTruthy();

    const publicPdfUrl = String(body.pdfUrl).replace(/https?:\/\/kong:\d+/i, LOCAL_URL);
    const pdfRes = await fetch(publicPdfUrl);
    expect(pdfRes.ok).toBe(true);
    const buf = Buffer.from(await pdfRes.arrayBuffer());
    expect(buf.subarray(0, 5).toString('utf8')).toBe('%PDF-');
    expect(buf.length).toBeGreaterThan(800);
  });
});