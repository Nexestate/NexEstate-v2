/**
 * WP-BACKUP Wave 2 — backup failure → notifications platform (design hook only).
 * Integrates with WP-D held `emit_platform_notification` via shared script helper — no DB writes, no email.
 */

import { emitPlatformNotificationHeld } from '../../lib/platform-notification-emit.mjs';

/**
 * @param {{
 *   jobId: string;
 *   step: string;
 *   errorCode: string;
 *   errorMessage: string;
 *   ownerPrincipalUserId?: string;
 * }} input
 */
const SYNTHETIC_ADMIN_RECIPIENT = '00000000-0000-4000-8000-000000000099';

export function buildBackupFailureNotification(input) {
  const dedupe_key = `backup:backup.failed:backup_job:${input.jobId}:${input.step}`;
  const technicalDetail = [
    `step=${input.step}`,
    `error_code=${input.errorCode}`,
    `error_message=${input.errorMessage.slice(0, 200)}`,
  ].join('; ');

  return {
    recipientUserId: input.ownerPrincipalUserId ?? SYNTHETIC_ADMIN_RECIPIENT,
    source: 'backup',
    eventType: 'backup.failed',
    dedupeKey: dedupe_key,
    dedupe_key,
    severity: 'critical',
    severityKind: 'operational',
    entityType: 'backup_job',
    entityId: input.jobId,
    title: 'כשל בגיבוי NexEstate (תשתית)',
    message:
      `שלב הגיבוי "${input.step}" נכשל (${input.errorCode}). ` +
      'אין שליחת מייל בשלב זה — יש לבדוק לוגים ולאמת שאין מחיקת עותקים.',
    link: '/admin/notifications',
    technicalDetail,
    legacyType: 'system',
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
  return emitPlatformNotificationHeld(payload, {
    env,
    logTag: 'backup_failure_alert',
    extraDryRunEnvKeys: ['BACKUP_ALERT_DRY_RUN'],
  });
}