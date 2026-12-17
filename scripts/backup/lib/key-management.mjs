/**
 * WP-BACKUP Wave 2 — encryption key handling (dev design; no vault I/O).
 */

export const KEY_ENV = Object.freeze({
  passphrase: 'BACKUP_PASSPHRASE',
  keyId: 'BACKUP_KEY_ID',
  previousPassphrase: 'BACKUP_PASSPHRASE_PREVIOUS',
});

/**
 * @param {NodeJS.ProcessEnv} [env]
 */
export function describeKeyMaterial(env = process.env) {
  const keyId = env[KEY_ENV.keyId]?.trim() || 'primary-unlabeled';
  const hasPass = Boolean(env[KEY_ENV.passphrase]?.trim());
  const hasPrev = Boolean(env[KEY_ENV.previousPassphrase]?.trim());
  return {
    key_id: keyId,
    passphrase_present: hasPass,
    previous_passphrase_present: hasPrev,
    rotation_ready: hasPass && hasPrev,
    storage: 'owner vault only (1Password / Bitwarden / offline) — never Git, never CI logs',
    algorithm: 'AES-256-GCM via scrypt-derived key (NXBK1 envelope in crypto-backup.mjs)',
  };
}

/**
 * Dev checklist for owner-operated rotation (no automatic re-encrypt in Wave 2).
 */
export function keyRotationRunbookSteps() {
  return [
    'Generate BACKUP_KEY_ID=v2 and new BACKUP_PASSPHRASE in owner vault.',
    'Set BACKUP_PASSPHRASE_PREVIOUS to the current passphrase before cutover.',
    'Re-encrypt latest daily + weekly artifacts with new passphrase (manual or approved CI).',
    'Keep previous passphrase until monthly tier artifacts expire (per retention policy).',
    'Document cutover timestamp in owner ops log (not in repo).',
  ];
}