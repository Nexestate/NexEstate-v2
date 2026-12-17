import type { NotificationSeverityKind, NotificationEventType } from './eventTypes';
import { NOTIFICATION_EVENT_TYPE, NOTIFICATION_SEVERITY_KIND } from './eventTypes';
import { isPlatformAdminRole } from './permissions';
import type { UserRole } from '../../types';

export type NotificationDisplayInput = {
  title: string;
  message: string;
  technicalDetail?: string | null;
  severityKind?: NotificationSeverityKind | null;
  eventType?: NotificationEventType | string;
};

export type NotificationDisplay = {
  title: string;
  message: string;
  technicalDetail?: string;
  severityKind?: NotificationSeverityKind;
};

const MAINTENANCE_COPY: Record<NotificationSeverityKind, { titleSuffix: string; tone: string }> = {
  [NOTIFICATION_SEVERITY_KIND.PLANNED_MAINTENANCE]: {
    titleSuffix: 'תחזוקה מתוכננת',
    tone: 'המערכת תהיה זמינה באופן מוגבל בזמן החלון המתוכנן.',
  },
  [NOTIFICATION_SEVERITY_KIND.UNEXPECTED_OUTAGE]: {
    titleSuffix: 'תקלה בלתי צפויה',
    tone: 'אנחנו עובדים על שחזור השירות בהקדם.',
  },
  [NOTIFICATION_SEVERITY_KIND.OPERATIONAL]: {
    titleSuffix: '',
    tone: '',
  },
};

export function userFacingTitleForMaintenance(
  baseTitle: string,
  severityKind: NotificationSeverityKind | null | undefined,
): string {
  if (
    severityKind === NOTIFICATION_SEVERITY_KIND.PLANNED_MAINTENANCE ||
    severityKind === NOTIFICATION_SEVERITY_KIND.UNEXPECTED_OUTAGE
  ) {
    const copy = MAINTENANCE_COPY[severityKind];
    return `${baseTitle} · ${copy.titleSuffix}`;
  }
  return baseTitle;
}

/** Technical detail (stack traces, provider IDs) only for platform admins. */
export function formatNotificationForViewer(
  input: NotificationDisplayInput,
  viewerRole: UserRole | undefined,
): NotificationDisplay {
  const severityKind = input.severityKind ?? undefined;
  let title = input.title;
  let message = input.message;

  if (
    input.eventType === NOTIFICATION_EVENT_TYPE.MAINTENANCE_PLANNED ||
    input.eventType === NOTIFICATION_EVENT_TYPE.SYSTEM_OUTAGE ||
    severityKind === NOTIFICATION_SEVERITY_KIND.PLANNED_MAINTENANCE ||
    severityKind === NOTIFICATION_SEVERITY_KIND.UNEXPECTED_OUTAGE
  ) {
    title = userFacingTitleForMaintenance(title, severityKind ?? null);
    const kind =
      severityKind ??
      (input.eventType === NOTIFICATION_EVENT_TYPE.SYSTEM_OUTAGE
        ? NOTIFICATION_SEVERITY_KIND.UNEXPECTED_OUTAGE
        : NOTIFICATION_SEVERITY_KIND.PLANNED_MAINTENANCE);
    const hint = MAINTENANCE_COPY[kind]?.tone;
    if (hint && !message.includes(hint)) {
      message = message.trim() ? `${message} ${hint}` : hint;
    }
  }

  const showTechnical = isPlatformAdminRole(viewerRole) && !!input.technicalDetail?.trim();
  return {
    title,
    message,
    severityKind,
    technicalDetail: showTechnical ? input.technicalDetail!.trim() : undefined,
  };
}