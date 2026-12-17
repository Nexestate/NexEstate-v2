/**
 * Synthetic drill RPO/RTO report shapes — targets are production draft goals, not SLAs.
 */

/** @typedef {'daily_logical' | 'pitr' | 'daily_synthetic' | 'storage_synthetic'} RpoTier */

export const REPORT_SCHEMA_VERSION = 2;

/** Production draft targets (BACKUP_DR_DISCOVERY_HE) — for within_target comparison only. */
export const PRODUCTION_DRAFT_TARGETS = {
  rpo_daily_max_minutes: 24 * 60,
  rpo_pitr_max_minutes: 2,
  rto_isolated_db_max_ms: 4 * 60 * 60 * 1000,
  rto_production_maintenance_max_ms: 8 * 60 * 60 * 1000,
  rto_storage_bundle_max_ms: 30 * 60 * 1000,
};

/**
 * @param {string} url
 * @returns {string}
 */
export function redactDatabaseUrl(url) {
  try {
    const normalized = url.replace(/^postgresql:/i, 'postgres:');
    const u = new URL(normalized);
    const host = u.hostname || 'localhost';
    const port = u.port || '5432';
    const db = u.pathname.replace(/^\//, '') || 'postgres';
    return `postgresql://***@${host}:${port}/${db}`;
  } catch {
    return 'postgresql://[redacted]';
  }
}

/**
 * @param {{
 *   tier?: RpoTier;
 *   backupCapturedAt?: string | null;
 *   restoreStartedAt: string;
 *   synthetic: boolean;
 * }} opts
 */
export function buildRpoSection(opts) {
  const { tier = 'daily_synthetic', backupCapturedAt, restoreStartedAt, synthetic } = opts;
  const restoreMs = new Date(restoreStartedAt).getTime();
  const capturedMs = backupCapturedAt ? new Date(backupCapturedAt).getTime() : null;
  const measuredMinutes =
    capturedMs != null && Number.isFinite(capturedMs)
      ? Math.round(((restoreMs - capturedMs) / 60_000) * 100) / 100
      : null;

  const targetMinutes =
    tier === 'pitr'
      ? PRODUCTION_DRAFT_TARGETS.rpo_pitr_max_minutes
      : PRODUCTION_DRAFT_TARGETS.rpo_daily_max_minutes;

  const withinTarget =
    measuredMinutes != null ? measuredMinutes <= targetMinutes : synthetic ? true : null;

  return {
    tier,
    synthetic,
    definition:
      'Maximum acceptable data loss window: time from last backup capture to restore start (synthetic fixture uses MANIFEST timestamps).',
    backup_captured_at: backupCapturedAt ?? null,
    restore_started_at: restoreStartedAt,
    measured_data_loss_minutes: measuredMinutes,
    /** @deprecated use measured_data_loss_minutes */
    measured_minutes: measuredMinutes,
    production_draft_target_minutes: targetMinutes,
    within_production_draft_target: withinTarget,
    note: synthetic
      ? 'Fixture timestamps only — not production backup schedule.'
      : 'Compare against owner-approved backup tier before release.',
  };
}

/**
 * @param {{
 *   scope: 'isolated_db_synthetic' | 'storage_bundle_synthetic';
 *   synthetic: boolean;
 *   measuredMs: number | null;
 *   phases?: Record<string, number | null>;
 *   live: boolean;
 * }} opts
 */
export function buildRtoSection(opts) {
  const { scope, synthetic, measuredMs, phases = {}, live } = opts;
  const targetMs =
    scope === 'storage_bundle_synthetic'
      ? PRODUCTION_DRAFT_TARGETS.rto_storage_bundle_max_ms
      : PRODUCTION_DRAFT_TARGETS.rto_isolated_db_max_ms;

  const withinTarget =
    measuredMs != null && live ? measuredMs <= targetMs : synthetic ? true : null;

  const liveNote =
    scope === 'storage_bundle_synthetic'
      ? 'Measured decrypt + inventory verification on fixture bundle.'
      : 'Measured on local Postgres when BACKUP_VERIFY_DB_URL is reachable.';

  return {
    scope,
    synthetic,
    definition:
      'Time to complete restore + verification in isolated drill (create temp DB, apply SQL, checks — or decrypt storage bundle).',
    measured_restore_verify_ms: measuredMs,
    /** @deprecated use measured_restore_verify_ms */
    measured_ms: measuredMs,
    phases_ms: phases,
    production_draft_target_ms: targetMs,
    within_production_draft_target: withinTarget,
    postgres_live: scope === 'isolated_db_synthetic' ? live : undefined,
    note: live
      ? liveNote
      : 'File-level / decrypt-only drill — live RTO not measured (psql or DB unreachable).',
  };
}

/**
 * @param {Record<string, unknown>} report
 */
export function attachLegacyRpoRtoFields(report) {
  const rpo = /** @type {{ measured_data_loss_minutes?: number | null }} */ (report.rpo);
  const rto = /** @type {{ measured_restore_verify_ms?: number | null }} */ (report.rto);
  report.measured_rpo_minutes = rpo?.measured_data_loss_minutes ?? null;
  report.measured_rto_ms = rto?.measured_restore_verify_ms ?? null;
  return report;
}