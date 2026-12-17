/**
 * WP-BACKUP Wave 2 — off-site storage cost comparison (USD/month estimates, Dec 2026).
 * Prefer owner existing infra when total cost and ops burden are lower.
 */

/** @type {Array<{
 *   id: string;
 *   label: string;
 *   db_logical_encrypted: boolean;
 *   storage_sync_encrypted: boolean;
 *   est_monthly_usd: { low: number; high: number; notes: string };
 *   deletion_safeguards: string[];
 *   fit_notes: string;
 * }>} */
export const STORAGE_PROVIDER_MATRIX = [
  {
    id: 'owner-existing-s3-compatible',
    label: 'Owner existing S3-compatible (MinIO / Wasabi / AWS S3 already paid)',
    db_logical_encrypted: true,
    storage_sync_encrypted: true,
    est_monthly_usd: {
      low: 0,
      high: 5,
      notes: 'Marginal egress + incremental GB only if bucket already exists',
    },
    deletion_safeguards: ['bucket versioning', 'IAM deny s3:DeleteObject without MFA', 'object lock (compliance mode) optional'],
    fit_notes: 'Preferred when owner already operates object storage — lowest marginal cost.',
  },
  {
    id: 'backblaze-b2',
    label: 'Backblaze B2 (new dedicated backup bucket)',
    db_logical_encrypted: true,
    storage_sync_encrypted: true,
    est_monthly_usd: { low: 1, high: 8, notes: '~$0.006/GB-month + minimal egress for drill restores' },
    deletion_safeguards: ['lifecycle rules', 'app keys scoped to single bucket', 'object lock (bucket retention)'],
    fit_notes: 'Strong cost default when no existing bucket; simple rclone integration.',
  },
  {
    id: 'aws-s3-ia',
    label: 'AWS S3 Standard-IA (new account/bucket)',
    db_logical_encrypted: true,
    storage_sync_encrypted: true,
    est_monthly_usd: { low: 2, high: 15, notes: 'Higher minimum footprint; IAM/OIDC mature' },
    deletion_safeguards: ['MFA delete on bucket', 'Object Lock', 'separate backup AWS account'],
    fit_notes: 'Pick if owner is already on AWS for other workloads.',
  },
  {
    id: 'gcs-nearline',
    label: 'Google Cloud Storage Nearline',
    db_logical_encrypted: true,
    storage_sync_encrypted: true,
    est_monthly_usd: { low: 2, high: 12, notes: 'Good if owner uses GCP; 30-day minimum storage duration' },
    deletion_safeguards: ['Bucket retention policy', 'locked policy admin', 'HMAC keys scoped'],
    fit_notes: 'Secondary choice when GCP is already in use.',
  },
  {
    id: 'supabase-only',
    label: 'Supabase managed backups only (S1/S2) — no off-site',
    db_logical_encrypted: false,
    storage_sync_encrypted: false,
    est_monthly_usd: { low: 0, high: 100, notes: 'Pro daily included; PITR add-on ~$100+' },
    deletion_safeguards: ['provider-side retention', 'no owner-held ciphertext'],
    fit_notes: 'Does not cover Storage objects; higher vendor lock-in.',
  },
];

/**
 * @param {boolean} ownerHasExistingObjectStorage
 */
export function recommendProvider(ownerHasExistingObjectStorage = false) {
  if (ownerHasExistingObjectStorage) {
    return {
      primary: 'owner-existing-s3-compatible',
      secondary: 'backblaze-b2',
      rationale:
        'Use existing paid bucket for encrypted logical DB + Storage manifests first; add B2 only if isolation or geography requires a second region.',
      stack: 'S4 logical dumps (NXBK1) + separate Storage sync · optional Supabase S1 when approved',
    };
  }
  return {
    primary: 'backblaze-b2',
    secondary: 'aws-s3-ia',
    rationale:
      'Low fixed cost for small SaaS footprint; pair with S4 encrypted logical DB until PITR is explicitly approved.',
    stack: 'S4 + B2 bucket with versioning · quarterly synthetic drill (this repo)',
  };
}