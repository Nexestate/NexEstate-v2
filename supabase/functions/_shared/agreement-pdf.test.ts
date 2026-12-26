import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { PDFDocument } from 'npm:pdf-lib@1.17.1';
import { strict as assert } from 'node:assert';
import { generateAndStoreAgreementPdf } from './agreement-pdf.ts';

const agreement = {
  id: '00000000-0000-0000-0000-000000000001',
  broker_id: '00000000-0000-0000-0000-000000000002',
  status: 'signed',
  signed_at: '2026-12-25T10:00:00Z',
  client_name: 'בדיקה',
  pdf_url: null,
  hidden_details: JSON.stringify({ agreement_clauses: 'סעיף בדיקה\n'.repeat(80) }),
  signature_data: { image: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=' },
};

Deno.test('manual recovery renders the saved signature and never updates the agreement', async () => {
  const before = structuredClone(agreement);
  let stored: Uint8Array | undefined;
  const client = {
    from: () => assert.fail('No database update allowed'),
    storage: {
      from: (bucket: string) => ({
        upload: (path: string, bytes: Uint8Array, options: { upsert: boolean }) => {
          assert.equal(bucket, 'signed-contracts');
          assert.equal(path, `${agreement.broker_id}/${agreement.id}.pdf`);
          assert.equal(options.upsert, false);
          if (stored) return Promise.resolve({ error: { message: 'duplicate' } });
          stored = bytes;
          return Promise.resolve({ error: null });
        },
        createSignedUrl: (_path: string, ttl: number) => {
          assert.equal(ttl, 300);
          return Promise.resolve({ data: { signedUrl: 'test-url' } });
        },
      }),
    },
  } as unknown as SupabaseClient;
  assert.equal(await generateAndStoreAgreementPdf(client, agreement, { recovery: true }), 'test-url');
  assert.ok(stored);
  assert.ok((await PDFDocument.load(stored)).getPageCount() > 1);
  assert.equal(await generateAndStoreAgreementPdf(client, agreement, { recovery: true }), null);
  assert.deepEqual(agreement, before);
});

Deno.test('recovery refuses unsigned, cached or missing signatures and corrupt images', async () => {
  const client = { storage: { from: () => assert.fail('Unexpected upload') } } as unknown as SupabaseClient;
  for (const change of [{ status: 'pending' }, { signed_at: null }, { pdf_url: 'existing' }, { signature_data: null }]) {
    assert.equal(await generateAndStoreAgreementPdf(client, { ...agreement, ...change }, { recovery: true }), null);
  }
  await assert.rejects(generateAndStoreAgreementPdf(client, {
    ...agreement, signature_data: { image: 'data:image/png;base64,broken' },
  }, { recovery: true }));
});
