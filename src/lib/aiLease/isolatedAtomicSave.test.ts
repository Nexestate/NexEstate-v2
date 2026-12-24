import { describe, expect, it } from 'vitest';
import {
  applyIsolatedAtomicSave,
  createEmptyIsolatedBusinessState,
  hydrateIsolatedCatalogRecords,
} from './isolatedAtomicSave';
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
    expect(future.state.history[future.state.history.length - 1]?.previousTenantId).toBe(first.tenantId);
    expect(future.state.history[future.state.history.length - 1]?.previousLeaseId).toBe(first.leaseId);
    expect(future.state.tenants.some((row) => row.id === first.tenantId)).toBe(true);
  });

  it('blocks a future lease whose start date is not after today', () => {
    const first = applyIsolatedAtomicSave(createEmptyIsolatedBusinessState(), {
      approved: true,
      idempotencyKey: 'save-1',
      operation: 'new_lease',
      fields: fields(),
      today: '2026-06-01',
    });
    const blocked = applyIsolatedAtomicSave(first.state, {
      approved: true,
      idempotencyKey: 'future-retro',
      operation: 'future_lease',
      existing: { unitId: first.unitId },
      agreedEndApproved: true,
      agreedEndDate: '2026-05-31',
      fields: fields({
        'tenant.display_name': 'שוכר רטרואקטיבי',
        'tenant.company_number': '516000009',
        'lease.start_date': '2026-05-01',
        'lease.end_date': '2027-04-30',
      }),
      today: '2026-06-01',
    });
    expect(blocked.ok).toBe(false);
    expect(blocked.conflict).toBe('future_start_required');
    expect(blocked.state.leases).toHaveLength(1);
    expect(blocked.state.units[0]?.tenant_id).toBe(first.tenantId);
  });

  it('saves a catalog-selected unit even when the document omitted the unit number', () => {
    const hydrated = hydrateIsolatedCatalogRecords(createEmptyIsolatedBusinessState(), {
      tenants: [{ id: 'tenant-demo-1', display_name: 'שוכר קיים' }],
      units: [
        {
          id: 'unit-demo-12',
          unit_number: '12A',
          tenant_id: 'tenant-demo-1',
          unit_status: 'occupied',
          property_id: 'prop-demo-tlv',
          catalog_unit_id: 'unit-demo-12',
        },
      ],
      leases: [
        {
          id: 'lease-demo-1',
          tenant_id: 'tenant-demo-1',
          unit_id: 'unit-demo-12',
          start_date: '2025-01-01',
          end_date: '2028-02-29',
          monthly_rent: 17000,
          status: 'active',
          version: 1,
          property_id: 'prop-demo-tlv',
          catalogLeaseId: 'lease-demo-1',
          catalogUnitId: 'unit-demo-12',
        },
      ],
    });
    const saved = applyIsolatedAtomicSave(hydrated, {
      approved: true,
      idempotencyKey: 'catalog-unit',
      operation: 'tenant_replacement',
      existing: { tenantId: 'tenant-demo-1', unitId: 'unit-demo-12', leaseId: 'lease-demo-1' },
      catalogTenantId: 'tenant-demo-1',
      catalogUnitId: 'unit-demo-12',
      catalogLeaseId: null,
      propertyId: 'prop-demo-tlv',
      agreedEndApproved: true,
      agreedEndDate: '2025-02-28',
      fields: fields({ 'unit.unit_number': '', 'tenant.display_name': 'שוכר קיים' }),
      today: '2026-06-01',
    });
    expect(saved.ok).toBe(true);
    expect(saved.state.units.some((row) => row.id === 'unit-demo-12' || row.catalog_unit_id === 'unit-demo-12')).toBe(true);
    expect(saved.state.leases.some((row) => row.id === 'lease-demo-1')).toBe(true);
    expect(saved.state.history[saved.state.history.length - 1]?.previousLeaseId).toBe('lease-demo-1');
    expect(saved.state.leases.find((row) => row.id === 'lease-demo-1')?.status).toBe('ended');
    expect(saved.state.tenants.find((row) => row.id === 'tenant-demo-1')?.display_name).toBe('שוכר קיים');
    expect(saved.state.leases.find((row) => row.id === saved.leaseId)?.catalogLeaseId ?? null).toBeNull();
    expect(saved.state.leases.find((row) => row.id === 'lease-demo-1')?.catalogLeaseId).toBe('lease-demo-1');
  });

  it('uses the day before the new start when replacement is approved without a stored agreed end', () => {
    const hydrated = hydrateIsolatedCatalogRecords(createEmptyIsolatedBusinessState(), {
      tenants: [{ id: 'tenant-1', display_name: 'שוכר קודם' }],
      units: [
        {
          id: 'unit-1',
          unit_number: '1',
          tenant_id: 'tenant-1',
          unit_status: 'occupied',
          property_id: 'prop-1',
          catalog_unit_id: 'unit-1',
        },
      ],
      leases: [
        {
          id: 'lease-1',
          tenant_id: 'tenant-1',
          unit_id: 'unit-1',
          start_date: '2024-01-01',
          end_date: '2026-12-31',
          monthly_rent: 12500,
          status: 'active',
          version: 1,
          property_id: 'prop-1',
          catalogLeaseId: 'lease-1',
        },
      ],
    });
    const saved = applyIsolatedAtomicSave(hydrated, {
      approved: true,
      idempotencyKey: 'agreed-end-fallback',
      operation: 'tenant_replacement',
      existing: { tenantId: 'tenant-2', unitId: 'unit-1', leaseId: 'lease-1' },
      catalogTenantId: 'tenant-2',
      catalogUnitId: 'unit-1',
      catalogLeaseId: null,
      propertyId: 'prop-1',
      agreedEndApproved: true,
      fields: fields({
        'tenant.display_name': 'שוכר חדש',
        'lease.start_date': '2025-03-01',
        'lease.end_date': '2028-02-29',
        'lease.monthly_rent': 18500,
        'lease.include_vat': true,
        'lease.vat_rate': 0.18,
      }),
      today: '2026-06-01',
    });
    expect(saved.ok).toBe(true);
    expect(saved.state.leases.find((row) => row.id === 'lease-1')?.agreed_end_date).toBe('2025-02-28');
    expect(saved.state.leases.find((row) => row.id === 'lease-1')?.end_date).toBe('2025-02-28');
    expect(saved.state.leases.find((row) => row.id === saved.leaseId)?.vat_rate).toBe(18);
  });

  it('does not create a tenant or reassign the unit when updating an existing lease', () => {
    const created = applyIsolatedAtomicSave(createEmptyIsolatedBusinessState(), {
      approved: true,
      idempotencyKey: 'save-1',
      operation: 'new_lease',
      fields: fields(),
    });
    const updated = applyIsolatedAtomicSave(created.state, {
      approved: true,
      idempotencyKey: 'save-update-tenant',
      operation: 'update',
      existing: {
        tenantId: created.tenantId,
        unitId: created.unitId,
        leaseId: created.leaseId,
      },
      fields: fields({ 'tenant.display_name': 'שוכר אחר', 'lease.monthly_rent': 5100 }),
    });
    expect(updated.ok).toBe(true);
    expect(updated.state.tenants).toHaveLength(1);
    expect(updated.state.units[0]?.tenant_id).toBe(created.tenantId);
    expect(updated.state.leases[0]?.tenant_id).toBe(created.tenantId);
  });

  it('ends an existing lease on agreed_end without creating a new lease', () => {
    const created = applyIsolatedAtomicSave(createEmptyIsolatedBusinessState(), {
      approved: true,
      idempotencyKey: 'base-end',
      operation: 'new_lease',
      fields: fields(),
      today: '2026-06-01',
    });
    const ended = applyIsolatedAtomicSave(created.state, {
      approved: true,
      idempotencyKey: 'agreed-end-1',
      operation: 'agreed_end',
      existing: { tenantId: created.tenantId, unitId: created.unitId, leaseId: created.leaseId },
      agreedEndApproved: true,
      agreedEndDate: '2026-09-30',
      fields: fields(),
      today: '2026-06-01',
    });
    expect(ended.ok).toBe(true);
    expect(ended.state.leases).toHaveLength(1);
    expect(ended.state.leases[0]?.status).toBe('ended');
    expect(ended.state.units[0]?.unit_status).toBe('vacant');
  });
});
