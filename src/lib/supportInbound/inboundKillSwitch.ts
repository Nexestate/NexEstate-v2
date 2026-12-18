/**
 * C2 inbound ingest kill-switch (fail-closed). Default disabled until production gate.
 * Aligns with C1: env `true` always blocks; DB must be explicit `false` to open the gate.
 * DB error / missing row → disabled. Env `false` does **not** bypass DB.
 * Keep in sync with supabase/functions/_shared/supportInboundKillSwitch.ts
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
