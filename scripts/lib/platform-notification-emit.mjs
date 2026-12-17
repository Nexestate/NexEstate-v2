/**
 * WP-D held `emit_platform_notification` — shared script-side hook (dry-run default).
 * No DB writes until held migration is applied and caller uses service_role RPC.
 *
 * @see src/lib/notifications/emitServer.ts — TypeScript mirror for Edge Functions
 * @see supabase/migrations-held/20261217180000_wp_d_notification_events_wave2.sql
 */

/**
 * @typedef {object} ScriptPlatformNotificationPayload
 * @property {string} recipientUserId
 * @property {string} source
 * @property {string} eventType
 * @property {string} title
 * @property {string} message
 * @property {string} [severity]
 * @property {string} [severityKind]
 * @property {string} [entityType]
 * @property {string} [entityId]
 * @property {string} [link]
 * @property {string} [technicalDetail]
 * @property {string} [agencyProfileId]
 * @property {string} [dedupeKey]
 * @property {string} [legacyType]
 */

const HELD_RPC = 'emit_platform_notification';

/**
 * @param {ScriptPlatformNotificationPayload} payload
 */
export function toHeldEmitPlatformNotificationRpcArgs(payload) {
  const dedupeKey =
    payload.dedupeKey?.trim() ||
    [
      payload.source,
      payload.eventType,
      payload.entityType ?? '',
      payload.entityId ?? '',
      payload.agencyProfileId ? `scope:${payload.agencyProfileId}` : '',
    ]
      .filter(Boolean)
      .join(':');

  return {
    p_recipient_user_id: payload.recipientUserId,
    p_source: payload.source,
    p_event_type: payload.eventType,
    p_title: payload.title,
    p_message: payload.message,
    p_severity: payload.severity ?? 'info',
    p_severity_kind: payload.severityKind ?? 'operational',
    p_entity_type: payload.entityType ?? null,
    p_entity_id: payload.entityId ?? null,
    p_link: payload.link ?? null,
    p_technical_detail: payload.technicalDetail ?? null,
    p_agency_profile_id: payload.agencyProfileId ?? null,
    p_dedupe_key: dedupeKey,
    p_legacy_type: payload.legacyType ?? 'system',
  };
}

/**
 * @param {NodeJS.ProcessEnv} env
 * @param {string[]} [extraDryRunEnvKeys] — when any key is explicitly `false`, dry-run is off
 */
function scriptEmitDryRun(env, extraDryRunEnvKeys = []) {
  if (env.PLATFORM_NOTIFICATION_EMIT_DRY_RUN === 'false') return false;
  for (const key of extraDryRunEnvKeys) {
    if (env[key] === 'false') return false;
  }
  return true;
}

/**
 * @param {ScriptPlatformNotificationPayload} payload
 * @param {{ env?: NodeJS.ProcessEnv; logTag?: string; extraDryRunEnvKeys?: string[] }} [opts]
 */
export function emitPlatformNotificationHeld(payload, opts = {}) {
  const env = opts.env ?? process.env;
  const rpcArgs = toHeldEmitPlatformNotificationRpcArgs(payload);
  const dryRun = scriptEmitDryRun(env, opts.extraDryRunEnvKeys ?? []);
  const line = JSON.stringify({
    event: 'platform_notification_emit',
    dry_run: dryRun,
    rpc: HELD_RPC,
    auth: 'service_role',
    args: rpcArgs,
    log_tag: opts.logTag ?? payload.eventType,
  });

  if (dryRun) {
    console.log(`[PLATFORM_NOTIFICATION_EMIT_DRY_RUN] ${line}`);
    return { sent: false, dry_run: true, rpc: HELD_RPC, args: rpcArgs };
  }

  console.warn(
    `[PLATFORM_NOTIFICATION_EMIT] Held SQL not wired from Node — log only. Edge should: supabase.rpc('${HELD_RPC}', args) with service_role after migration apply.`,
  );
  console.log(line);
  return {
    sent: false,
    dry_run: false,
    rpc: HELD_RPC,
    args: rpcArgs,
    reason: 'held_sql_not_applied_from_script',
  };
}