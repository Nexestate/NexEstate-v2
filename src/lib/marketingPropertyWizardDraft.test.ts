import { describe, expect, it, beforeEach, vi } from 'vitest';
import {
  beginFreshMarketingWizardScope,
  clearMarketingWizardDraftForScope,
  loadMarketingWizardDraft,
  readActiveMarketingWizardScope,
  saveMarketingWizardDraft,
} from './marketingPropertyWizardDraft';
import { emptyMarketingAttributes } from './marketingListingAttributes';

const emptyForm = {
  title: '',
  kind: 'apartment' as const,
  status: 'for_sale' as const,
  visibility: 'private' as const,
  price: '',
  city: '',
  address: '',
  rooms: '',
  bathrooms: '',
  area_sqm: '',
  floor: '',
  total_floors: '',
  parking_spots: '',
  year_built: '',
  lat: '',
  lng: '',
  description: '',
  featured: false,
};

describe('marketingPropertyWizardDraft', () => {
  beforeEach(() => {
    const bag: Record<string, string> = {};
    const sess: Record<string, string> = {};
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => bag[k] ?? null,
      setItem: (k: string, v: string) => {
        bag[k] = v;
      },
      removeItem: (k: string) => {
        delete bag[k];
      },
      clear: () => {
        for (const k of Object.keys(bag)) delete bag[k];
      },
    });
    vi.stubGlobal('sessionStorage', {
      getItem: (k: string) => sess[k] ?? null,
      setItem: (k: string, v: string) => {
        sess[k] = v;
      },
      removeItem: (k: string) => {
        delete sess[k];
      },
      clear: () => {
        for (const k of Object.keys(sess)) delete sess[k];
      },
    });
  });

  it('isolates drafts per broker and scope', () => {
    const scopeA = beginFreshMarketingWizardScope('broker-a');
    saveMarketingWizardDraft('broker-a', scopeA, {
      brokerId: 'broker-a',
      scopeKey: scopeA,
      propertyId: 'p1',
      listingId: '',
      step: 2,
      savedAt: new Date().toISOString(),
      payload: {
        form: { ...emptyForm, title: 'A' },
        marketingAttributes: emptyMarketingAttributes(),
        region: '',
        neighborhood: '',
        urlFallback: '',
      },
    });

    const scopeB = beginFreshMarketingWizardScope('broker-b');
    saveMarketingWizardDraft('broker-b', scopeB, {
      brokerId: 'broker-b',
      scopeKey: scopeB,
      propertyId: 'p2',
      listingId: '',
      step: 1,
      savedAt: new Date().toISOString(),
      payload: {
        form: { ...emptyForm, title: 'B' },
        marketingAttributes: emptyMarketingAttributes(),
        region: '',
        neighborhood: '',
        urlFallback: '',
      },
    });

    expect(loadMarketingWizardDraft('broker-a', scopeA)?.payload.form.title).toBe('A');
    expect(loadMarketingWizardDraft('broker-b', scopeB)?.payload.form.title).toBe('B');
    expect(loadMarketingWizardDraft('broker-b', scopeA)).toBeNull();
  });

  it('rejects draft when brokerId mismatches', () => {
    const scope = beginFreshMarketingWizardScope('broker-a');
    saveMarketingWizardDraft('broker-a', scope, {
      brokerId: 'broker-a',
      scopeKey: scope,
      propertyId: '',
      listingId: '',
      step: 0,
      savedAt: '',
      payload: {
        form: emptyForm,
        marketingAttributes: emptyMarketingAttributes(),
        region: '',
        neighborhood: '',
        urlFallback: '',
      },
    });
    expect(loadMarketingWizardDraft('broker-evil', scope)).toBeNull();
  });

  it('clears scope from session on explicit clear', () => {
    const scope = beginFreshMarketingWizardScope('u1');
    expect(readActiveMarketingWizardScope('u1')).toBe(scope);
    clearMarketingWizardDraftForScope('u1', scope);
    expect(readActiveMarketingWizardScope('u1')).toBeNull();
  });
});