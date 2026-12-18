import { describe, expect, it } from 'vitest';
import {
  applyApprovedDiffs,
  detectPossibleDuplicateTenants,
  listSyntheticFixtureIds,
  loadSyntheticFixture,
  reconcileDiff,
  validateAiLeaseExtraction,
} from './index';

describe('synthetic AI lease fixtures', () => {
  it('exposes exactly three pilot fixtures', () => {
    expect(listSyntheticFixtureIds()).toHaveLength(3);
    for (const id of listSyntheticFixtureIds()) {
      const data = loadSyntheticFixture(id);
      expect(data.synthetic).toBe(true);
      expect(data.fixture_id).toBe(id);
    }
  });
});

describe('validateAiLeaseExtraction', () => {
  it('accepts live (non-synthetic) payloads with a local fixture id', () => {
    const office = loadSyntheticFixture('synthetic-lease-office-tlv-001');
    const live = { ...office, fixture_id: 'local-upload-1', synthetic: false };
    const result = validateAiLeaseExtraction(live);
    expect(result.ok).toBe(true);
  });
});

describe('reconcileDiff', () => {
  it('never sets humanApprove and flags historical VAT fields as blocked', () => {
    const extracted = loadSyntheticFixture('synthetic-lease-office-tlv-001');
    const result = reconcileDiff(
      {
        id: 'lease-demo-1',
        start_date: '2025-01-01',
        end_date: '2028-02-29',
        monthly_rent: 17000,
        include_vat: true,
        vat_rate: 0.17,
      },
      extracted,
    );

    expect(result.hasProposedChanges).toBe(true);
    for (const item of result.items) {
      expect(item.humanApprove).toBe(false);
    }

    const rent = result.items.find((i) => i.field === 'monthly_rent');
    expect(rent?.status).toBe('proposed_change');
    expect(rent?.applyBlocked).toBe(true);
    expect(rent?.applyBlockedReason).toBe('historical_vat');
  });

  it('does not invent values for fields missing from extraction', () => {
    const extracted = loadSyntheticFixture('synthetic-lease-warehouse-003');
    const result = reconcileDiff(
      {
        id: 'lease-demo-2',
        start_date: '2023-01-01',
        end_date: '2025-12-31',
        monthly_rent: 9800,
        deposit: 20000,
      },
      extracted,
    );
    const deposit = result.items.find((i) => i.field === 'deposit');
    expect(deposit?.extractedValue).toBeNull();
    expect(deposit?.applyBlocked).toBe(true);
    expect(deposit?.humanApprove).toBe(false);
  });

  it('applyApprovedDiffs only applies explicitly approved non-blocked items', () => {
    const extracted = loadSyntheticFixture('synthetic-lease-retail-002');
    const diff = reconcileDiff(
      {
        id: 'lease-demo-3',
        start_date: '2024-01-01',
        end_date: '2027-06-14',
        monthly_rent: 12000,
      },
      extracted,
    );
    const startItem = diff.items.find((i) => i.field === 'start_date');
    expect(startItem?.status).toBe('proposed_change');

    const unchanged = applyApprovedDiffs(
      { id: 'lease-demo-3', start_date: '2024-01-01', end_date: '2027-06-14', monthly_rent: 12000 },
      diff.items,
    );
    expect(unchanged.start_date).toBe('2024-01-01');

    const approvedItems = diff.items.map((item) =>
      item.field === 'start_date'
        ? { ...item, humanApprove: true as const, applyBlocked: false }
        : item,
    );
    const updated = applyApprovedDiffs(
      { id: 'lease-demo-3', start_date: '2024-01-01', end_date: '2027-06-14', monthly_rent: 12000 },
      approvedItems,
    );
    expect(updated.start_date).toBe('2024-06-15');
  });
});

describe('detectPossibleDuplicateTenants', () => {
  it('stub flags matches without auto-linking', () => {
    const extracted = loadSyntheticFixture('synthetic-lease-office-tlv-001');
    const out = detectPossibleDuplicateTenants(
      [
        { id: 't1', full_name: 'אחר', phone: '050-000-0000' },
        { id: 't2', full_name: 'חברת דוגמה בע"מ (פיקטיבי)', id_number: '999000111' },
      ],
      extracted.tenant_hint,
    );
    expect(out.requiresManualReview).toBe(true);
    expect(out.possibleDuplicateTenantIds.sort()).toEqual(['t1', 't2']);
  });
});