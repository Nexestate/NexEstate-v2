import { isAiLeasePersistToDatabaseEnabled } from '../productCapabilities';
import { isDemoMode, isMissingRelation, requireSupabase, throwIfError } from '../services/serviceHelpers';
import { updateUnit } from '../services/unitsService';
import type { IsolatedAtomicSaveResult, IsolatedBusinessState } from './isolatedAtomicSave';
import { buildLeaseImportPersistPlan, isCatalogUuid, type LeaseImportPersistPlan } from './leaseImportPersistPlan';

const SNAPSHOT_PREFIX = 'nexestate-lease-import-snapshot:';

export type LeaseImportPersistOutcome = {
  attempted: boolean;
  saved: boolean;
  blockedReasonHe: string | null;
  snapshotKey: string | null;
};

async function historyTableReady(): Promise<boolean> {
  const client = requireSupabase();
  const { error } = await client.from('lease_rental_history').select('id').limit(1);
  if (!error) return true;
  if (isMissingRelation(error)) return false;
  throw error;
}

async function snapshotAffectedRows(userId: string, plan: LeaseImportPersistPlan): Promise<string> {
  const client = requireSupabase();
  const snapshot: Record<string, unknown> = { at: new Date().toISOString(), userId };
  if (plan.snapshotIds.leaseIds.length) {
    const { data, error } = await client.from('leases').select('*').in('id', plan.snapshotIds.leaseIds);
    throwIfError(error);
    snapshot.leases = data ?? [];
  }
  if (plan.snapshotIds.tenantIds.length) {
    const { data, error } = await client.from('tenants').select('*').in('id', plan.snapshotIds.tenantIds);
    throwIfError(error);
    snapshot.tenants = data ?? [];
  }
  if (plan.snapshotIds.unitIds.length) {
    const { data, error } = await client.from('property_units').select('*').in('id', plan.snapshotIds.unitIds);
    throwIfError(error);
    snapshot.units = data ?? [];
  }
  const key = `${SNAPSHOT_PREFIX}${userId}:${Date.now()}`;
  sessionStorage.setItem(key, JSON.stringify(snapshot));
  return key;
}

export async function persistLeaseImportIfEnabled(input: {
  userId: string;
  persistEnabled?: boolean;
  before: IsolatedBusinessState;
  result: IsolatedAtomicSaveResult;
}): Promise<LeaseImportPersistOutcome> {
  const persistEnabled = input.persistEnabled ?? isAiLeasePersistToDatabaseEnabled();
  if (!persistEnabled || isDemoMode()) {
    return {
      attempted: false,
      saved: false,
      blockedReasonHe: persistEnabled ? null : 'כתיבה עסקית לשרת כבויה. השמירה נשארת בסביבה המבודדת.',
      snapshotKey: null,
    };
  }

  let historyReady = false;
  try {
    historyReady = await historyTableReady();
  } catch (error) {
    return {
      attempted: true,
      saved: false,
      blockedReasonHe: error instanceof Error ? error.message : 'בדיקת טבלת ההיסטוריה נכשלה.',
      snapshotKey: null,
    };
  }

  const plan = buildLeaseImportPersistPlan({
    persistEnabled: true,
    historyTableReady: historyReady,
    before: input.before,
    result: input.result,
  });
  if (!plan.ok) {
    return { attempted: true, saved: false, blockedReasonHe: plan.blockedReasonHe, snapshotKey: null };
  }

  const snapshotKey = await snapshotAffectedRows(input.userId, plan);
  const client = requireSupabase();
  const idMap = new Map<string, string>();

  try {
    for (const op of plan.ops) {
      if (op.kind === 'insert_tenant') {
        const { data, error } = await client
          .from('tenants')
          .insert({
            manager_id: input.userId,
            broker_id: input.userId,
            full_name: op.full_name,
            tenant_type: op.company_number ? 'company' : 'individual',
            company_number: op.company_number,
            id_number: op.id_number,
            phone: op.phone,
            email: op.email,
            status: 'active',
          })
          .select('id')
          .single();
        throwIfError(error);
        if (!data?.id) throw new Error('יצירת שוכר לא החזירה מזהה.');
        idMap.set(op.localId, data.id as string);
      } else if (op.kind === 'update_tenant_missing_only') {
        const { error } = await client.from('tenants').update(op.patch).eq('id', op.tenantId);
        throwIfError(error);
      } else if (op.kind === 'end_lease') {
        const { error } = await client
          .from('leases')
          .update({
            is_active: false,
            terminated_date: op.agreedEndDate,
            end_date: op.agreedEndDate,
            termination_reason: 'tenant_replacement',
            updated_at: new Date().toISOString(),
          })
          .eq('id', op.leaseId);
        throwIfError(error);
      } else if (op.kind === 'insert_lease') {
        const tenantId = idMap.get(op.tenantLocalId) ?? op.tenantLocalId;
        if (!isCatalogUuid(tenantId)) throw new Error('חסר מזהה שוכר לשמירת החוזה.');
        const { data, error } = await client
          .from('leases')
          .insert({
            manager_id: input.userId,
            property_id: op.propertyId,
            unit_id: op.unitId,
            tenant_id: tenantId,
            start_date: op.start_date,
            end_date: op.end_date,
            monthly_rent: op.monthly_rent,
            deposit: op.deposit,
            include_vat: op.include_vat ?? false,
            vat_rate: op.vat_rate,
            is_active: op.is_active,
          })
          .select('id')
          .single();
        throwIfError(error);
        if (!data?.id) throw new Error('יצירת חוזה לא החזירה מזהה.');
        idMap.set(op.localId, data.id as string);
      } else if (op.kind === 'update_lease_missing_only') {
        if (Object.keys(op.patch).length === 0) continue;
        const { error } = await client.from('leases').update(op.patch).eq('id', op.leaseId);
        throwIfError(error);
      } else if (op.kind === 'occupy_unit') {
        const tenantId = idMap.get(op.tenantLocalId) ?? op.tenantLocalId;
        if (!isCatalogUuid(tenantId)) throw new Error('חסר מזהה שוכר לעדכון היחידה.');
        await updateUnit(op.unitId, {
          unit_status: 'occupied',
          tenant_id: tenantId,
          monthly_rent: op.monthly_rent ?? undefined,
        });
      } else if (op.kind === 'insert_history') {
        const { error } = await client.from('lease_rental_history').insert({
          manager_id: input.userId,
          property_id: op.history.propertyId,
          unit_id: isCatalogUuid(op.history.unitId) ? op.history.unitId : plan.snapshotIds.unitIds[0],
          lease_id: idMap.get(op.history.leaseId) ?? (isCatalogUuid(op.history.leaseId) ? op.history.leaseId : null),
          tenant_id: idMap.get(op.history.tenantId) ?? (isCatalogUuid(op.history.tenantId) ? op.history.tenantId : null),
          previous_lease_id: isCatalogUuid(op.history.previousLeaseId) ? op.history.previousLeaseId : null,
          previous_tenant_id: isCatalogUuid(op.history.previousTenantId) ? op.history.previousTenantId : null,
          operation: op.history.operation,
          idempotency_key: op.history.idempotencyKey,
          document_ref: op.history.documentRef,
          effective_date: op.history.effectiveDate,
          actor_user_id: op.history.actorUserId,
          approved_by_user_id: op.history.approvedByUserId,
          reason: op.history.reason,
          notes: op.history.notes,
          before_state: op.history.before,
          after_state: op.history.after,
        });
        throwIfError(error);
      }
    }
  } catch (error) {
    return {
      attempted: true,
      saved: false,
      blockedReasonHe:
        error instanceof Error
          ? `השמירה לשרת נעצרה: ${error.message}. הרשומות שצולמו לפני הכתיבה נשמרו מקומית לשחזור ידני.`
          : 'השמירה לשרת נעצרה.',
      snapshotKey,
    };
  }

  return { attempted: true, saved: true, blockedReasonHe: null, snapshotKey };
}
