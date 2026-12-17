import type { PermissionLevel, UserRole } from '../types';
import type { PropertyWithUnits } from '../types/domain';
import { isFinanceLedgerEnabled } from './productCapabilities';
import { isPrivilegedAdminRole } from './services/adminUsersService';

/** Platform staff inspects metadata — never implies business edit rights. */
export type AdminPropertyViewMode = 'platform_inspect' | 'business_delegate';

export type AdminPropertyAccess = {
  viewMode: AdminPropertyViewMode;
  /** Read-only platform drill-down (admin route). */
  canPlatformInspect: boolean;
  /** Open `/broker/properties/:id` workspace — explicit business relationship only. */
  canOpenBusinessWorkspace: boolean;
  businessPermission: PermissionLevel | null;
  /** Summary KPIs shown on admin overview (non-ledger). */
  canViewOccupancySummary: boolean;
  /** Ledger / payments panels — business permission + product flag (server must enforce). */
  canViewFinanceLedger: boolean;
  canViewTenantPii: boolean;
  auditHint: string;
};

export function canViewAdminPropertyDrilldown(access: AdminPropertyAccess): boolean {
  return access.canPlatformInspect || access.canViewOccupancySummary;
}

export type ResolveAdminPropertyAccessInput = {
  actorId: string;
  actorRole: UserRole | undefined;
  property: Pick<PropertyWithUnits, 'id' | 'broker_id' | 'owner_id'>;
  /** Actor's share row on this property, if any. */
  sharedPermission: PermissionLevel | null;
};

function isBusinessOwnerOrBroker(
  actorId: string,
  property: Pick<PropertyWithUnits, 'broker_id' | 'owner_id'>,
): boolean {
  return actorId === property.broker_id || actorId === property.owner_id;
}

function businessManagePermission(
  actorId: string,
  property: Pick<PropertyWithUnits, 'broker_id' | 'owner_id'>,
  sharedPermission: PermissionLevel | null,
): PermissionLevel | null {
  if (isBusinessOwnerOrBroker(actorId, property)) return 'admin';
  if (sharedPermission === 'admin' || sharedPermission === 'edit') return sharedPermission;
  return sharedPermission;
}

/** Client-side gate for UI scaffolding — authoritative checks belong in RLS/RPC + audit. */
export function resolveAdminPropertyAccess(
  input: ResolveAdminPropertyAccessInput,
): AdminPropertyAccess {
  const platform = isPrivilegedAdminRole(input.actorRole);
  const businessPerm = businessManagePermission(
    input.actorId,
    input.property,
    input.sharedPermission,
  );
  const canOpenBusiness =
    businessPerm === 'admin' || businessPerm === 'edit' || isBusinessOwnerOrBroker(input.actorId, input.property);

  const canFinance =
    canOpenBusiness && isFinanceLedgerEnabled();

  return {
    viewMode: canOpenBusiness ? 'business_delegate' : 'platform_inspect',
    canPlatformInspect: platform,
    canOpenBusinessWorkspace: canOpenBusiness,
    businessPermission: businessPerm,
    canViewOccupancySummary: platform || Boolean(businessPerm),
    canViewFinanceLedger: canFinance,
    /** Full tenant directory (כולל פרטי קשר) — רק הרשאת עסק, לא צפיית פלטפורמה. */
    canViewTenantPii: Boolean(businessPerm) || isBusinessOwnerOrBroker(input.actorId, input.property),
    auditHint: platform
      ? 'צפיית פלטפורמה — ללא עריכה; פעולות רגישות דורשות הרשאת עסק מפורשת ורישום ביקורת בשרת.'
      : 'גישה עסקית — פעולות עריכה רק במרחב הברוקר/בעלים.',
  };
}