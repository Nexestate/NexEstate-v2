/**
 * C2 inbound ingest kill-switch (fail-closed). Default disabled until production gate.
 * Keeps parity with supabase/functions/_shared/supportInboundKillSwitch.ts
 */
export function interpretSupportInboundIngestDisabled(input: {
  envValue?: string | null;
  dbValue?: string | null;
  dbError?: boolean;
  dbRowMissing?: boolean;
}): boolean {
  const env = (input.envValue || '').trim().toLowerCase();
  if (env === 'true') return true;
  if (env === 'false') return false;

  if (input.dbError) return true;
  if (input.dbRowMissing) return true;

  const db = (input.dbValue || '').trim().toLowerCase();
  return db !== 'false';
}