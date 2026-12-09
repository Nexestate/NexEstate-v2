import { describe, expect, it, beforeEach, vi } from 'vitest';
import {
  buildInitialUnitListingDraft,
  draftKey,
  isUnitAvailableForMarketing,
  saveUnitListingDraft,
  loadUnitListingDraftForUnit,
  unitListingMarketingUi,
} from './marketingListingDraft';

describe('marketingListingDraft', () => {
  beforeEach(() => {
    const bag: Record<string, string> = {};
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => bag[k] ?? null,
      setItem: (k: string, v: string) => {
        bag[k] = v;
      },
      clear: () => {
        for (const k of Object.keys(bag)) delete bag[k];
      },
    });
  });

  it('marketable only when available', () => {
    expect(isUnitAvailableForMarketing({ unit_status: 'available' })).toBe(true);
    expect(isUnitAvailableForMarketing({ unit_status: 'occupied' })).toBe(false);
  });

  it('does not prefill askPrice from rent', () => {
    const d = buildInitialUnitListingDraft(
      { id: 'p1', title: 'בניין', city: 'תל אביב', address: 'רחוב 1' },
      {
        id: 'u1',
        property_id: 'p1',
        unit_number: '3',
        unit_status: 'available',
        monthly_rent: 5000,
      } as never,
    );
    expect(d.askPrice).toBe('');
  });

  it('persists draft and updates UI labels', () => {
    const property = { id: 'p1', title: 'בניין', city: 'תל אביב', address: 'רחוב 1' };
    const unit = { id: 'u1', property_id: 'p1', unit_number: '3', unit_status: 'available' } as never;
    const draft = buildInitialUnitListingDraft(property, unit);
    saveUnitListingDraft(draft);
    expect(loadUnitListingDraftForUnit('p1', 'u1')).toBeDefined();
    expect(unitListingMarketingUi('p1', 'u1').buttonLabel).toBe('המשך עריכת טיוטה');
    expect(draftKey('p1', 'u1', 'for_rent')).toBe('p1:u1:for_rent');
  });
});