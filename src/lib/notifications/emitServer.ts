import type { EmitPlatformNotificationPayload } from './emitPayload';
import { normalizeEmitPayload } from './emitPayload';
import { defaultSeverityKindForEvent } from './eventTypes';

/** Postgres args for held `public.emit_platform_notification` (service_role only). */
export type EmitPlatformNotificationRpcParams = {
  p_recipient_user_id: string;
  p_source: string;
  p_event_type: string;
  p_title: string;
  p_message: string;
  p_severity: string;
  p_severity_kind: string;
  p_entity_type: string | null;
  p_entity_id: string | null;
  p_link: string | null;
  p_technical_detail: string | null;
  p_agency_profile_id: string | null;
  p_dedupe_key: string;
  p_legacy_type: string;
};

export const EMIT_PLATFORM_NOTIFICATION_HELD_MIGRATION =
  'supabase/migrations-held/20261217180000_wp_d_notification_events_wave2.sql';

/**
 * Map app/Edge payload → RPC kwargs. Keeps dedupe + legacy `notifications.type` aligned with FE helpers.
 */
export function toEmitPlatformNotificationRpcParams(
  payload: EmitPlatformNotificationPayload,
): EmitPlatformNotificationRpcParams {
  const normalized = normalizeEmitPayload(payload);
  const severityKind =
    payload.severityKind ?? defaultSeverityKindForEvent(payload.eventType);

  return {
    p_recipient_user_id: payload.recipientUserId,
    p_source: payload.source,
    p_event_type: payload.eventType,
    p_title: payload.title,
    p_message: payload.message,
    p_severity: normalized.severity ?? 'info',
    p_severity_kind: severityKind,
    p_entity_type: payload.entityType ?? null,
    p_entity_id: payload.entityId ?? null,
    p_link: payload.link ?? null,
    p_technical_detail: payload.technicalDetail ?? null,
    p_agency_profile_id: payload.agencyProfileId ?? null,
    p_dedupe_key: normalized.dedupeKey,
    p_legacy_type: normalized.legacyType,
  };
}

export type EdgeEmitPlatformNotificationPlan = {
  rpc: 'emit_platform_notification';
  params: EmitPlatformNotificationRpcParams;
  auth: 'service_role';
  heldMigrationPath: string;
  edgeExample: string;
};

/**
 * Documentation bundle for Edge Functions — no network I/O.
 *
 * After held SQL is applied on `ynpdtbgmbunntckqmcaf`, call from Deno with the project's
 * `SUPABASE_SERVICE_ROLE_KEY` (never expose to the browser):
 *
 * ```ts
 * import { createClient } from 'npm:@supabase/supabase-js@2';
 * import { toEmitPlatformNotificationRpcParams } from '../../../src/lib/notifications/emitServer.ts';
 *
 * const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
 * const params = toEmitPlatformNotificationRpcParams(payload);
 * const { data, error } = await admin.rpc('emit_platform_notification', params);
 * ```
 */
export function planEdgeEmitPlatformNotification(
  payload: EmitPlatformNotificationPayload,
): EdgeEmitPlatformNotificationPlan {
  const params = toEmitPlatformNotificationRpcParams(payload);
  return {
    rpc: 'emit_platform_notification',
    params,
    auth: 'service_role',
    heldMigrationPath: EMIT_PLATFORM_NOTIFICATION_HELD_MIGRATION,
    edgeExample:
      "admin.rpc('emit_platform_notification', toEmitPlatformNotificationRpcParams(payload))",
  };
}