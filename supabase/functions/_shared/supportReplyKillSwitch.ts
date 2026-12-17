/**
 * Kill-switch interpretation for Sprint C1 staff reply sends.
 * Fail-closed: missing / unreadable / non-explicit-false → disabled (block send).
 * Keep in sync with src/lib/services/supportReplyKillSwitch.ts
 */
export function interpretSupportReplySendDisabled(input: {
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
