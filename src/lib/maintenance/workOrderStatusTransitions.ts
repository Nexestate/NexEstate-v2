import type { ServiceRequestStatus } from './opsModels';

const TERMINAL: ReadonlySet<ServiceRequestStatus> = new Set(['done', 'cancelled']);

const ALLOWED: Record<ServiceRequestStatus, readonly ServiceRequestStatus[]> = {
  open: ['scheduled', 'cancelled'],
  scheduled: ['open', 'done', 'cancelled'],
  done: [],
  cancelled: [],
};

export function canTransitionServiceRequestStatus(
  from: ServiceRequestStatus,
  to: ServiceRequestStatus,
): boolean {
  if (from === to) return true;
  if (TERMINAL.has(from)) return false;
  return ALLOWED[from]?.includes(to) ?? false;
}

export function assertServiceRequestStatusTransition(
  from: ServiceRequestStatus,
  to: ServiceRequestStatus,
): void {
  if (!canTransitionServiceRequestStatus(from, to)) {
    throw new Error(`מעבר סטטוס לא חוקי: ${from} → ${to}`);
  }
}