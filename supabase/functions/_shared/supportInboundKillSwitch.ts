/**
 * C2 inbound ingest kill-switch — keep in sync with src/lib/supportInbound/inboundKillSwitch.ts
 * Fail-closed: env true blocks; DB error/missing blocks; only DB explicit false opens the gate.
 */
export function interpretSupportInboundIngestDisabled(input: {
  envValue?: string | null;
  dbValue?: string | null;
  dbError?: boolean;
  dbRowMissing?: boolean;
}): boolean {
  const env = (input.envValue || '').trim().toLowerCase();
  if (env === 'true') return true;

  if (input.dbError) return true;
  if (input.dbRowMissing) return true;

  const db = (input.dbValue || '').trim().toLowerCase();
  return db !== 'false';
}
