import { describe, expect, it } from 'vitest';
import { applyIsolatedAtomicSave, createEmptyIsolatedBusinessState } from './isolatedAtomicSave';
import type { ApprovedImportField } from './documentUnderstanding/atomicImportPlan';
import { buildLeaseImportAtomicPayload, buildLeaseImportPersistPlan } from './leaseImportPersistPlan';

function fields(values: Record<string, unknown>): ApprovedImportField[] {
  return Object.entries(values).map(([key, documentValue]) => ({
    key,
    approved: true,
    documentValue,
    foundInDocument: documentValue != null && documentValue !== '',
  }));
}

const propertyId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const unitId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const tenantId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const leaseId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

function occupiedState() {
  const state = createEmptyIsolatedBusinessState();
  state.tenants.push({ id: tenantId, display_name: 'שוכר קיים' });
  state.units.push({
    id: unitId,
    unit_number: '12',
    tenant_id: tenantId,
    unit_status: 'occupied',
    property_id: propertyId,
    catalog_unit_id: unitId,
  });
  state.leases.push({
    id: leaseId,
    tenant_id: tenantId,
    unit_id: unitId,
    start_date: '2026-01-01',
    end_date: '2026-12-31',
    monthly_rent: 4000,
    status: 'active',
    version: 1,
    property_id: propertyId,
    catalogLeaseId: leaseId,
    catalogUnitId: unitId,
    catalogTenantId: tenantId,
  });
  return state;
}

describe('lease import persist plan', () => {
  it('blocks when persist flag is off', () => {
    const before = createEmptyIsolatedBusinessState();
    const result = applyIsolatedAtomicSave(before, {
      approved: true,
      idempotencyKey: 'k1',
      operation: 'new_lease',
      propertyId,
      catalogUnitId: unitId,
      existing: { unitId },
      fields: fields({
        'tenant.display_name': 'שוכר חדש',
        'unit.unit_number': '3',
        'lease.start_date': '2026-04-01',
        'lease.monthly_rent': 3500,
      }),
    });
    const plan = buildLeaseImportPersistPlan({
      persistEnabled: false,
      historyTableReady: true,
      before,
      result,
    });
    expect(plan.ok).toBe(false);
    expect(plan.blockedReasonHe).toMatch(/כבויה/);
  });

  it('blocks partial persist when history table is missing', () => {
    const before = occupiedState();
    const result = applyIsolatedAtomicSave(before, {
      approved: true,
      idempotencyKey: 'k2',
      operation: 'update',
      propertyId,
      catalogUnitId: unitId,
      catalogLeaseId: leaseId,
      existing: { tenantId, unitId, leaseId },
      fields: fields({ 'lease.deposit': 7000 }),
    });
    const plan = buildLeaseImportPersistPlan({
      persistEnabled: true,
      historyTableReady: false,
      before,
      result,
    });
    expect(plan.ok).toBe(false);
    expect(plan.blockedReasonHe).toMatch(/היסטוריית/);
  });

  it('plans replacement with history and without inventing payment', () => {
    const before = occupiedState();
    const result = applyIsolatedAtomicSave(before, {
      approved: true,
      idempotencyKey: 'k3',
      operation: 'tenant_replacement',
      agreedEndApproved: true,
      agreedEndDate: '2026-03-31',
      propertyId,
      catalogUnitId: unitId,
      existing: { unitId, leaseId },
      fields: fields({
        'tenant.display_name': 'שוכר מחליף',
        'unit.unit_number': '12',
        'lease.start_date': '2026-04-01',
        'lease.end_date': '2027-03-31',
        'lease.monthly_rent': 4200,
      }),
    });
    expect(result.conflict).toBeNull();
    expect(result.ok).toBe(true);
    const plan = buildLeaseImportPersistPlan({
      persistEnabled: true,
      historyTableReady: true,
      before,
      result,
    });
    expect(plan.ok).toBe(true);
    expect(plan.ops.some((op) => op.kind === 'end_lease')).toBe(true);
    expect(plan.ops.some((op) => op.kind === 'insert_history')).toBe(true);
    expect(plan.ops.some((op) => op.kind === 'occupy_unit')).toBe(true);
    const payload = buildLeaseImportAtomicPayload({
      persistEnabled: true,
      historyTableReady: true,
      before,
      result,
    });
    expect(payload.ok).toBe(true);
    if (payload.ok) {
      expect(payload.payload.operation).toBe('tenant_replacement');
      expect(payload.payload.monthly_rent).toBe(4200);
      expect(payload.payload.monthly_rent_amount_basis).toBe('unknown');
      expect(payload.payload.previous_lease_id).toBe(leaseId);
      expect(payload.payload.fields_approved).toBe(true);
      expect(payload.payload.before_state).toBeNull();
      expect(payload.payload.after_state).toBeNull();
    }
  });

  it('sends an approved rent change instead of keeping the previous amount', () => {
    const before = occupiedState();
    const result = applyIsolatedAtomicSave(before, {
      approved: true,
      idempotencyKey: 'k4',
      operation: 'update',
      propertyId,
      catalogUnitId: unitId,
      catalogLeaseId: leaseId,
      existing: { tenantId, unitId, leaseId },
      fields: fields({ 'lease.monthly_rent': 4550 }),
    });
    expect(result.ok).toBe(true);
    const payload = buildLeaseImportAtomicPayload({
      persistEnabled: true,
      historyTableReady: true,
      before,
      result,
    });
    expect(payload.ok).toBe(true);
    if (payload.ok) {
      expect(payload.payload.operation).toBe('update');
      expect(payload.payload.monthly_rent).toBe(4550);
      expect(payload.payload.fields_approved).toBe(true);
    }
  });
});
