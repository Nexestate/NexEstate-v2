import { expect, test } from '@playwright/test';
import { createUser, promoteLocalAdmin, serviceClient, suffix } from './helpers';

test('admin JWT cannot mutate signed signing_links content', async () => {
  const tag = suffix();
  const broker = await createUser('broker', `adm-sign-${tag}`);
  const adminUser = await createUser('broker', `adm-${tag}`);
  promoteLocalAdmin(adminUser.id);
  const db = serviceClient();

  const token = `adm-test-${tag}`;
  const { data: row, error: ins } = await db
    .from('signing_links')
    .insert({
      broker_id: broker.id,
      token,
      client_name: 'לקוח חתום',
      client_phone: '0500000000',
      agreement_type: 'exclusive',
      deal_type: 'sale',
      property_description: 'נכס',
      status: 'signed',
      signed_at: new Date().toISOString(),
      signature_data: { image: 'base64-synthetic' },
      pdf_url: 'https://example.invalid/signed.pdf',
      hidden_details: JSON.stringify({ agreement_clauses: 'סעיף מקורי' }),
    })
    .select('id')
    .single();
  expect(ins).toBeNull();

  const { count } = await adminUser.client
    .from('signing_links')
    .update({ client_name: 'פריצת אדמין' }, { count: 'exact' })
    .eq('id', row!.id);
  expect(count ?? 0).toBe(0);

  const { data: still } = await db.from('signing_links').select('client_name').eq('id', row!.id).single();
  expect(still?.client_name).toBe('לקוח חתום');
});