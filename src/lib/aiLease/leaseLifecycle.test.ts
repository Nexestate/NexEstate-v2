import { describe, expect, it } from 'vitest';
import { applyIsolatedAtomicSave, createEmptyIsolatedBusinessState } from './isolatedAtomicSave';
import { activateDueFutureLeases, cancelFutureLease } from './futureLeaseActivation';
import { buildLeaseReplacementPreview, detectPeriodConflict } from './leaseReplacementPreview';
import { describeUnitOccupancy } from './leaseUnitOccupancy';
import { defaultOperationKind } from './leaseImportOperationKind';
import { routeLeaseDocumentUnderstanding } from './documentUnderstanding/routing';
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
    ...overrides,
  };
  return Object.entries(values).map(([key, documentValue]) => ({
    key,
    approved: true,
    documentValue,
    foundInDocument: documentValue != null && documentValue !== '',
  }));
}

describe('lease lifecycle matching and activation', () => {
  it('proposes replacement or future lease instead of always creating a new lease', () => {
    expect(defaultOperationKind(false)).toBe('new_lease');
    expect(defaultOperationKind(true, { occupiedUnit: true, differentTenant: true })).toBe('tenant_replacement');
    expect(defaultOperationKind(true, { occupiedUnit: true, futureStart: true })).toBe('future_lease');
    expect(defaultOperationKind(true, { documentKind: 'annex' })).toBe('import_annex');
  });

  it('detects overlap and gap without auto-ending the previous lease', () => {
    expect(detectPeriodConflict('2026-12-31', '2026-12-15').kind).toBe('overlap');
    expect(detectPeriodConflict('2026-10-01', '2026-12-01').kind).toBe('gap');
    expect(detectPeriodConflict('2026-12-31', '2027-01-01').kind).toBe('none');
  });

  it('activates a due future lease once and can cancel before activation', () => {
    const first = applyIsolatedAtomicSave(createEmptyIsolatedBusinessState(), {
      approved: true,
      idempotencyKey: 'base',
      operation: 'new_lease',
      fields: fields(),
      today: '2026-06-01',
    });
    const future = applyIsolatedAtomicSave(first.state, {
      approved: true,
      idempotencyKey: 'future',
      operation: 'future_lease',
      existing: { unitId: first.unitId },
      agreedEndApproved: true,
      agreedEndDate: '2026-12-31',
      fields: fields({
        'tenant.display_name': 'שוכר עתידי',
        'tenant.company_number': '516000002',
        'lease.start_date': '2027-01-01',
      }),
      today: '2026-06-01',
    });
    const cancelled = cancelFutureLease(future.state, future.leaseId!);
    expect(cancelled.leases.find((row) => row.id === future.leaseId)?.status).toBe('cancelled');

    const activated = activateDueFutureLeases(future.state, { today: '2027-01-01' });
    expect(activated.activatedLeaseIds).toContain(future.leaseId);
    expect(activated.state.units[0]?.tenant_id).toBe(future.tenantId);
    const replay = activateDueFutureLeases(activated.state, { today: '2027-01-02' });
    expect(replay.activatedLeaseIds).toHaveLength(0);
  });

  it('blocks future activation when the previous lease changed after approval', () => {
    const first = applyIsolatedAtomicSave(createEmptyIsolatedBusinessState(), {
      approved: true,
      idempotencyKey: 'base',
      operation: 'new_lease',
      fields: fields(),
      today: '2026-06-01',
    });
    const future = applyIsolatedAtomicSave(first.state, {
      approved: true,
      idempotencyKey: 'future',
      operation: 'future_lease',
      existing: { unitId: first.unitId },
      agreedEndApproved: true,
      agreedEndDate: '2026-12-31',
      fields: fields({
        'tenant.display_name': 'שוכר עתידי',
        'tenant.company_number': '516000002',
        'lease.start_date': '2027-01-01',
      }),
      today: '2026-06-01',
    });
    const changed = {
      ...future.state,
      leases: future.state.leases.map((row) =>
        row.id === first.leaseId ? { ...row, end_date: '2027-06-30', agreed_end_date: '2027-06-30', version: row.version + 1 } : row,
      ),
    };
    const blocked = activateDueFutureLeases(changed, { today: '2027-01-01' });
    expect(blocked.activatedLeaseIds).toHaveLength(0);
    expect(blocked.blocked[0]?.code).toBe('previous_lease_changed');
    expect(blocked.state.units[0]?.tenant_id).toBe(first.tenantId);
  });

  it('does not activate a future lease before the approved effective date', () => {
    const first = applyIsolatedAtomicSave(createEmptyIsolatedBusinessState(), {
      approved: true,
      idempotencyKey: 'base-early',
      operation: 'new_lease',
      fields: fields(),
      today: '2026-06-01',
    });
    const future = applyIsolatedAtomicSave(first.state, {
      approved: true,
      idempotencyKey: 'future-early',
      operation: 'future_lease',
      existing: { unitId: first.unitId },
      agreedEndApproved: true,
      agreedEndDate: '2026-12-31',
      fields: fields({
        'tenant.display_name': 'שוכר עתידי',
        'tenant.company_number': '516000002',
        'lease.start_date': '2027-01-01',
      }),
      today: '2026-06-01',
    });
    const early = activateDueFutureLeases(future.state, { today: '2026-12-31' });
    expect(early.activatedLeaseIds).toHaveLength(0);
    expect(early.state.units[0]?.tenant_id).toBe(first.tenantId);
    expect(early.state.leases.find((row) => row.id === future.leaseId)?.status).toBe('future');
  });

  it('blocks activation when the unit moved to another property', () => {
    const first = applyIsolatedAtomicSave(createEmptyIsolatedBusinessState(), {
      approved: true,
      idempotencyKey: 'base-moved',
      operation: 'new_lease',
      fields: fields(),
      today: '2026-06-01',
      propertyId: 'prop-a',
    });
    const future = applyIsolatedAtomicSave(first.state, {
      approved: true,
      idempotencyKey: 'future-moved',
      operation: 'future_lease',
      existing: { unitId: first.unitId },
      agreedEndApproved: true,
      agreedEndDate: '2026-12-31',
      propertyId: 'prop-a',
      fields: fields({
        'tenant.display_name': 'שוכר עתידי',
        'tenant.company_number': '516000002',
        'lease.start_date': '2027-01-01',
      }),
      today: '2026-06-01',
    });
    const moved = {
      ...future.state,
      units: future.state.units.map((row) => ({ ...row, property_id: 'prop-b' })),
    };
    const blocked = activateDueFutureLeases(moved, { today: '2027-01-01' });
    expect(blocked.activatedLeaseIds).toHaveLength(0);
    expect(blocked.blocked[0]?.code).toBe('unit_property_mismatch');
  });

  it('blocks activation when a competing future lease exists', () => {
    const first = applyIsolatedAtomicSave(createEmptyIsolatedBusinessState(), {
      approved: true,
      idempotencyKey: 'base-competing',
      operation: 'new_lease',
      fields: fields(),
      today: '2026-06-01',
    });
    const future = applyIsolatedAtomicSave(first.state, {
      approved: true,
      idempotencyKey: 'future-competing',
      operation: 'future_lease',
      existing: { unitId: first.unitId },
      agreedEndApproved: true,
      agreedEndDate: '2026-12-31',
      fields: fields({
        'tenant.display_name': 'שוכר עתידי',
        'tenant.company_number': '516000002',
        'lease.start_date': '2027-01-01',
      }),
      today: '2026-06-01',
    });
    const competing = {
      ...future.state,
      leases: [
        ...future.state.leases,
        {
          ...future.state.leases.find((row) => row.id === future.leaseId)!,
          id: 'future-other',
          tenant_id: 'tenant-other',
        },
      ],
    };
    const blocked = activateDueFutureLeases(competing, { today: '2027-01-01' });
    expect(blocked.activatedLeaseIds).toHaveLength(0);
    expect(blocked.blocked[0]?.code).toBe('competing_future_lease');
    expect(blocked.state.units[0]?.tenant_id).toBe(first.tenantId);
  });

  it('keeps occupancy labels for hundreds of units without relying on unit names as ids', () => {
    const units = Array.from({ length: 240 }, (_, i) => ({
      id: `u-${i}`,
      property_id: 'p1',
      label: `יחידה ${i}`,
      unit_number: String(i),
      floor: i % 10,
      area_sqm: 40 + (i % 5),
    }));
    const leases = [{ id: 'l1', property_id: 'p1', unit_id: 'u-7', tenant_id: 't1', label: 'חוזה', start_date: '2026-01-01', end_date: '2026-12-31' }];
    const tenants = [{ id: 't1', property_id: 'p1', full_name: 'שוכר קיים' }];
    const occupied = describeUnitOccupancy(units[7]!, leases, tenants, '2026-06-01');
    expect(occupied.kind).toBe('occupied');
    expect(occupied.tenantLabel).toBe('שוכר קיים');
    expect(describeUnitOccupancy(units[8]!, leases, tenants, '2026-06-01').kind).toBe('vacant');
    const preview = buildLeaseReplacementPreview({
      unit: units[7]!,
      leases,
      tenants,
      newTenantLabel: 'שוכר חדש',
      newStart: '2027-02-01',
      today: '2026-06-01',
    });
    expect(preview.requiresAgreedEndApproval).toBe(true);
    expect(preview.activateImmediately).toBe(false);
    expect(preview.proposedAgreedEnd).toBe('2027-01-31');
  });

  it('routes complex or incomplete documents locally and never selects an external provider', () => {
    const route = routeLeaseDocumentUnderstanding({ text: 'חוזה קצר', pageCount: 9 });
    expect(route.providerId).toBe('local-heuristic');
    expect(route.localOnly).toBe(true);
    expect(route.recommendExternalReview).toBe(true);
  });
});
