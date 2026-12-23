/**
 * Classify a Postgres URI for NexEstate backups.
 * Never prints the URI or password.
 */

export const PROJECT_REF = 'ynpdtbgmbunntckqmcaf';
export const DIRECT_HOST = `db.${PROJECT_REF}.supabase.co`;
export const SESSION_POOLER_HOST = 'aws-0-eu-central-1.pooler.supabase.com';

export function classifyDatabaseUri(uri) {
  if (!uri || typeof uri !== 'string') {
    return { ok: false, kind: 'missing', hints: ['missing'] };
  }
  try {
    const parsed = new URL(uri.replace(/^postgres:/, 'postgresql:'));
    const host = parsed.hostname.toLowerCase();
    const port = parsed.port || '5432';
    const hints = [];
    if (!parsed.protocol.startsWith('postgres')) hints.push('scheme-invalid');

    const isDirect = host === DIRECT_HOST && (port === '5432' || port === '');
    const isSessionPooler =
      host === SESSION_POOLER_HOST && port === '5432' && parsed.username.includes(PROJECT_REF);
    const isTransactionPooler = host.includes('pooler') && port === '6543';

    if (isDirect) hints.push('direct-5432');
    if (isSessionPooler) hints.push('session-pooler-5432');
    if (isTransactionPooler) hints.push('transaction-pooler-6543-rejected');
    if (host.includes('pooler') && port !== '5432' && port !== '6543') {
      hints.push('pooler-unknown-port');
    }
    if (!isDirect && !isSessionPooler && !isTransactionPooler) hints.push('unrecognized-host');

    const ok = (isDirect || isSessionPooler) && !hints.includes('scheme-invalid');
    return {
      ok,
      kind: isDirect ? 'direct' : isSessionPooler ? 'session-pooler' : isTransactionPooler ? 'transaction-pooler' : 'unknown',
      hints,
    };
  } catch {
    return { ok: false, kind: 'parse-failed', hints: ['parse-failed'] };
  }
}
