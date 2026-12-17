/**
 * WP-BACKUP Wave 2 — backup failure → notifications platform (design hook only).
 * Integrates with WP-D `notification_events` / `notifications` — no DB writes, no email.
 */

/**
 * @param {{
 *   jobId: string;
 *   step: string;
 *   errorCode: string;
 *   errorMessage: string;
 *   ownerPrincipalUserId?: string;
 * }} input
 */
export function buildBackupFailureNotification(input) {
  const dedupe_key = `backup_job_failed:${input.jobId}:${input.step}`;
  return {
    source: 'backup_runner',
    type: 'backup_job_failed',
    dedupe_key,
    severity: 'critical',
    severity_kind: 'incident',
    entity_type: 'backup_job',
    entity_id: input.jobId,
    title: 'כשל בגיבוי NexEstate (תשתית)',
    message:
      `שלב הגיבוי "${input.step}" נכשל (${input.errorCode}). ` +
      'אין שליחת מייל בשלב זה — יש לבדוק לוגים ולאמת שאין מחיקת עותקים.',
    link: '/admin/notifications',
    metadata: {
      step: input.step,
      error_code: input.errorCode,
      error_message_redacted: input.errorMessage.slice(0, 200),
      dry_run: true,
    },
    target_roles: ['admin', 'superadmin'],
    optional_user_id: input.ownerPrincipalUserId ?? null,
  };
}

/**
 * @param {ReturnType<typeof buildBackupFailureNotification>} payload
 * @param {NodeJS.ProcessEnv} [env]
 */
export function emitBackupFailureAlert(payload, env = process.env) {
  const dryRun = env.BACKUP_ALERT_DRY_RUN !== 'false';
  const line = JSON.stringify({ event: 'backup_failure_alert', dry_run: dryRun, payload });
  if (dryRun) {
    console.log(`[BACKUP_ALERT_DRY_RUN] ${line}`);
    return { sent: false, dry_run: true, payload };
  }
  console.warn(
    'BACKUP_ALERT_DRY_RUN=false but Wave 2 has no producer wired — still not sending. Wire WP-D emit_notification in a future PR.',
  );
  return { sent: false, dry_run: false, payload, reason: 'producer_not_wired' };
}