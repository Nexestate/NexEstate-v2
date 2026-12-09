import { jsonResponse, optionsResponse } from '../_shared/cors.ts';
import { sendResendEmail } from '../_shared/resend.ts';
import { createAdminClient } from '../_shared/supabase-admin.ts';

/**
 * Delivers a queued tenant message batch created by `create_tenant_message_batch`.
 * Provider: TENANT_MESSAGING_PROVIDER = 'resend' | 'mock'. Unset → 'mock' only on a local stack,
 * otherwise 'disabled' (nothing is sent) so production never sends without explicit configuration.
 */

type Provider = 'resend' | 'mock' | 'disabled';
const MAX_ATTEMPTS = 3;

function resolveProvider(): Provider {
  const explicit = Deno.env.get('TENANT_MESSAGING_PROVIDER');
  if (explicit === 'resend' || explicit === 'mock') return explicit;
  const url = Deno.env.get('SUPABASE_URL') ?? '';
  return /kong:8000|127\.0\.0\.1|localhost/.test(url) ? 'mock' : 'disabled';
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

function renderBody(body: string, name: string): string {
  return body.replace(/\{\{name\}\}/g, name);
}

async function deliver(
  provider: Provider,
  to: string,
  subject: string,
  text: string,
): Promise<{ ok: boolean; id?: string; error?: string }> {
  if (provider === 'mock') {
    // Local QA: addresses containing "+fail" simulate a provider rejection.
    if (to.includes('+fail')) return { ok: false, error: 'mock_provider_rejected' };
    return { ok: true, id: `mock_${crypto.randomUUID()}` };
  }
  if (provider === 'resend') {
    const html = `<div dir="rtl" style="font-family:Arial,sans-serif;white-space:pre-wrap">${escapeHtml(text)}</div>`;
    return sendResendEmail({ to, subject, html });
  }
  return { ok: false, error: 'provider_disabled' };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return optionsResponse();
  if (req.method !== 'POST') return jsonResponse({ error: 'method_not_allowed' }, 405);

  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) return jsonResponse({ error: 'unauthorized' }, 401);

  const admin = createAdminClient();
  const { data: userData, error: userErr } = await admin.auth.getUser(token);
  if (userErr || !userData.user) return jsonResponse({ error: 'unauthorized' }, 401);
  const userId = userData.user.id;

  const { batchId, retryFailed } = (await req.json().catch(() => ({}))) as {
    batchId?: string;
    retryFailed?: boolean;
  };
  if (!batchId) return jsonResponse({ error: 'missing_batch_id' }, 400);

  const provider = resolveProvider();
  if (provider === 'disabled') return jsonResponse({ error: 'messaging_provider_not_configured' }, 503);

  // Atomic claim: only one invocation may move a batch into 'sending' (prevents double delivery on retry/parallel calls).
  const { data: claimed, error: claimErr } = await admin
    .from('tenant_message_batches')
    .update({ status: 'sending', provider })
    .eq('id', batchId)
    .eq('manager_id', userId)
    .eq('channel', 'email')
    .in('status', retryFailed ? ['partial', 'failed'] : ['queued'])
    .select('id, subject, body')
    .maybeSingle();
  if (claimErr) return jsonResponse({ error: 'claim_failed' }, 500);
  if (!claimed) {
    const { data: current } = await admin
      .from('tenant_message_batches')
      .select('id, status, manager_id, sent_count, failed_count, skipped_count')
      .eq('id', batchId)
      .maybeSingle();
    if (!current || current.manager_id !== userId) return jsonResponse({ error: 'not_found' }, 404);
    return jsonResponse({ batchId, status: current.status, alreadyProcessed: true, ...current, manager_id: undefined });
  }

  const { data: recipients } = await admin
    .from('tenant_message_recipients')
    .select('id, recipient_name, recipient_email, attempts')
    .eq('batch_id', batchId)
    .in('status', ['pending', 'failed'])
    .lt('attempts', MAX_ATTEMPTS);

  for (const r of recipients ?? []) {
    const result = await deliver(provider, r.recipient_email!, claimed.subject, renderBody(claimed.body, r.recipient_name));
    await admin
      .from('tenant_message_recipients')
      .update({
        status: result.ok ? 'sent' : 'failed',
        error: result.ok ? null : (result.error ?? 'send_failed').slice(0, 200),
        provider_message_id: result.id ?? null,
        attempts: r.attempts + 1,
        sent_at: result.ok ? new Date().toISOString() : null,
      })
      .eq('id', r.id);
  }

  const { data: all } = await admin.from('tenant_message_recipients').select('status').eq('batch_id', batchId);
  const count = (s: string) => (all ?? []).filter((x) => x.status === s).length;
  const sent = count('sent');
  const failed = count('failed');
  const skipped = count('skipped');
  const status = failed === 0 ? (sent > 0 ? 'sent' : 'failed') : sent > 0 ? 'partial' : 'failed';

  await admin
    .from('tenant_message_batches')
    .update({ status, sent_count: sent, failed_count: failed, skipped_count: skipped, completed_at: new Date().toISOString() })
    .eq('id', batchId);

  return jsonResponse({ batchId, status, sent_count: sent, failed_count: failed, skipped_count: skipped, provider });
});
