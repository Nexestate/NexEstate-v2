import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { strict as assert } from 'node:assert';
import { toPublicSigningLink } from './public-signing-link.ts';
import { isPublicSigningToken, issueSignedPdfUrl, mayManageSigningLink, signedPdfPath } from './signing-access.ts';

const broker = '00000000-0000-0000-0000-000000000001';
const id = '00000000-0000-0000-0000-000000000002';
const link = { id, broker_id: broker, status: 'signed', signed_at: '2026-12-25', pdf_url: 'untrusted' };

Deno.test('public lookup hides contact details and respects address visibility even with property enrichment', () => {
  const row = { status: 'opened', client_phone: 'private', client_email: 'private', exact_address: 'private' };
  const extras = { property_address: 'private', property_title: 'private' };
  const result = toPublicSigningLink(row, extras);
  assert.equal(result.property_address, null);
  assert.equal(result.property_title, null);
  assert.equal(result.exact_address, null);
  assert.equal(result.client_phone, undefined);
  assert.equal(result.client_email, undefined);
  assert.equal(toPublicSigningLink({ ...row, show_address_before_signing: true }, extras).property_address, 'private');
});

Deno.test('authorization checks the ban gate before broker or admin access', async () => {
  const client = (active: boolean, admin: boolean) => ({
    rpc: (name: string) => Promise.resolve({ data: name === 'auth_uid_not_banned' ? active : admin }),
  }) as unknown as SupabaseClient;
  assert.equal(await mayManageSigningLink(client(false, true), broker, broker), false);
  assert.equal(await mayManageSigningLink(client(true, false), broker, broker), true);
  assert.equal(await mayManageSigningLink(client(true, false), id, broker), false);
  assert.equal(await mayManageSigningLink(client(true, true), id, broker), true);
});

Deno.test('public links exclude drafts and invalid inputs', () => {
  assert.equal(isPublicSigningToken('draft-test'), false);
  assert.equal(isPublicSigningToken(' '), false);
  assert.equal(isPublicSigningToken(null), false);
  assert.equal(isPublicSigningToken('sample'), true);
});

Deno.test('only a canonical signed PDF is eligible for a new URL', async () => {
  const client = {
    storage: {
      from: (bucket: string) => ({
        createSignedUrl: (path: string, ttl: number) => {
          assert.equal(bucket, 'signed-contracts');
          assert.equal(path, `${broker}/${id}.pdf`);
          assert.equal(ttl, 300);
          return Promise.resolve({ data: { signedUrl: 'issued' } });
        },
      }),
    },
  } as unknown as SupabaseClient;
  assert.equal(signedPdfPath(link, true), `${broker}/preview/${id}.pdf`);
  assert.equal(await issueSignedPdfUrl(client, link, 300), 'issued');
  assert.equal(await issueSignedPdfUrl(client, { ...link, id: '../wrong' }, 300), null);
  assert.equal(await issueSignedPdfUrl(client, { ...link, signed_at: null }, 300), null);
  assert.equal(await issueSignedPdfUrl(client, { ...link, status: 'revoked' }, 300), null);
});

Deno.test('failed URL issuance does not return a cached pointer', async () => {
  const client = {
    storage: { from: () => ({ createSignedUrl: () => Promise.resolve({ error: 'missing bucket' }) }) },
  } as unknown as SupabaseClient;
  assert.equal(await issueSignedPdfUrl(client, link, 300), null);
});
