import { describe, expect, it } from 'vitest';
import { applyIsolatedAtomicSave, createEmptyIsolatedBusinessState } from './isolatedAtomicSave';
import type { ApprovedImportField } from './documentUnderstanding/atomicImportPlan';

function fields(overrides: Partial<Record<string, unknown>> = {}): ApprovedImportField[] {
  const values: Record<string, unknown> = {
    'tenant.display_name': 'שוכר בדיקה',
    'tenant.company_number': '516136066',
    'unit.unit_number': '12',
    'unit.area_sqm': 80,
    'lease.start_date': '2026-01-01',
    'lease.end_date': '2026-12-31',
    'lease.monthly_rent': 5000,
    'lease.include_vat': true,
    'lease.payment_received': 5000,
    ...overrides,
  };
  return Object.entries(values).map(([key, documentValue]) => ({
    key,
    approved: true,
    documentValue,
    foundInDocument: documentValue != null && documentValue !== '',
  }));
}

describe('isolated atomic business save', () => {
  it('creates tenant, unit and lease together and updates occupancy without inferring payment', () => {
    const result = applyIsolatedAtomicSave(createEmptyIsolatedBusinessState(), {
      approved: true,
      idempotencyKey: 'save-1',
      operation: 'new_lease',
      fields: fields(),
      documentRef: 'doc-1',
    });
    expect(result.ok).toBe(true);
    expect(result.state.tenants).toHaveLength(1);
    expect(result.state.units[0]?.unit_status).toBe('occupied');
    expect(result.state.units[0]?.monthly_rent).toBe(5000);
    expect(result.state.leases[0]?.document_ref).toBe('doc-1');
    expect(result.state.leases[0]).not.toHaveProperty('payment_received');
  });

  it('does not overwrite existing values with missing document fields', () => {
    const created = applyIsolatedAtomicSave(createEmptyIsolatedBusinessState(), {
      approved: true,
      idempotencyKey: 'save-1',
      operation: 'new_lease',
      fields: fields(),
    });
    const updated = applyIsolatedAtomicSave(created.state, {
      approved: true,
      idempotencyKey: 'save-2',
      operation: 'update',
      existing: {
        tenantId: created.tenantId,
        unitId: created.unitId,
        leaseId: created.leaseId,
      },
      fields: fields({ 'lease.monthly_rent': '', 'tenant.display_name': 'שוכר בדיקה' }),
    });
    expect(updated.ok).toBe(true);
    expect(updated.state.leases[0]?.monthly_rent).toBe(5000);
  });

  it('rolls back a mid-save failure and stays idempotent on retry', () => {
    const failed = applyIsolatedAtomicSave(createEmptyIsolatedBusinessState(), {
      approved: true,
      idempotencyKey: 'save-fail',
      operation: 'new_lease',
      fields: fields(),
      failAfter: 'unit',
    });
    expect(failed.ok).toBe(false);
    expect(failed.rolledBack).toBe(true);
    expect(failed.state.tenants).toHaveLength(0);
    expect(failed.state.leases).toHaveLength(0);

    const first = applyIsolatedAtomicSave(createEmptyIsolatedBusinessState(), {
      approved: true,
      idempotencyKey: 'save-ok',
      operation: 'new_lease',
      fields: fields(),
    });
    const replay = applyIsolatedAtomicSave(first.state, {
      approved: true,
      idempotencyKey: 'save-ok',
      operation: 'new_lease',
      fields: fields(),
    });
    expect(replay.replayed).toBe(true);
    expect(replay.state.leases).toHaveLength(1);
  });

  it('requires explicit approval and blocks a duplicate new lease', () => {
    const denied = applyIsolatedAtomicSave(createEmptyIsolatedBusinessState(), {
      approved: false,
      idempotencyKey: 'no-approve',
      operation: 'new_lease',
      fields: fields(),
    });
    expect(denied.conflict).toBe('approval_required');

    const first = applyIsolatedAtomicSave(createEmptyIsolatedBusinessState(), {
      approved: true,
      idempotencyKey: 'save-1',
      operation: 'new_lease',
      fields: fields(),
    });
    const duplicate = applyIsolatedAtomicSave(first.state, {
      approved: true,
      idempotencyKey: 'save-dup',
      operation: 'new_lease',
      fields: fields(),
    });
    expect(duplicate.conflict).toBe('duplicate_lease');
    expect(duplicate.state.leases).toHaveLength(1);
  });

  it('keeps the current tenant on a future replacement until activation', () => {
    const first = applyIsolatedAtomicSave(createEmptyIsolatedBusinessState(), {
      approved: true,
      idempotencyKey: 'save-1',
      operation: 'new_lease',
      fields: fields(),
      today: '2026-06-01',
    });
    const blocked = applyIsolatedAtomicSave(first.state, {
      approved: true,
      idempotencyKey: 'replace-blocked',
      operation: 'future_lease',
      existing: { unitId: first.unitId },
      fields: fields({
        'tenant.display_name': 'שוכר חדש',
        'tenant.company_number': '516000001',
        'lease.start_date': '2027-01-01',
        'lease.end_date': '2027-12-31',
      }),
      today: '2026-06-01',
    });
    expect(blocked.conflict).toBe('agreed_end_approval_required');

    const future = applyIsolatedAtomicSave(first.state, {
      approved: true,
      idempotencyKey: 'replace-ok',
      operation: 'future_lease',
      existing: { unitId: first.unitId },
      agreedEndApproved: true,
      agreedEndDate: '2026-12-31',
      fields: fields({
        'tenant.display_name': 'שוכר חדש',
        'tenant.company_number': '516000001',
        'lease.start_date': '2027-01-01',
        'lease.end_date': '2027-12-31',
      }),
      today: '2026-06-01',
    });
    expect(future.ok).toBe(true);
    expect(future.state.tenants).toHaveLength(2);
    expect(future.state.leases).toHaveLength(2);
    expect(future.state.units[0]?.tenant_id).toBe(first.tenantId);
    expect(future.state.leases.find((row) => row.id === future.leaseId)?.status).toBe('future');
    expect(future.state.leases.find((row) => row.id === first.leaseId)?.document_ref ?? null).toBe(
      first.state.leases[0]?.document_ref ?? null,
    );
  });
});
