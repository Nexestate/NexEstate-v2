import { describe, expect, it } from 'vitest';
import { filterAuctionEligibleProperties, isPropertyEligibleForAuction } from './auctionEligibility';
import type { PropertyWithUnits } from '../types/domain';

function row(partial: Partial<PropertyWithUnits> & { id: string; broker_id: string }): PropertyWithUnits {
  return {
    units: [],
    totalUnits: 0,
    occupiedUnits: 0,
    monthlyIncome: 0,
    title: 't',
    city: 'c',
    price: 1,
    kind: 'apartment',
    status: 'for_sale',
    visibility: 'private',
    featured: false,
    ...partial,
  } as PropertyWithUnits;
}

describe('auctionEligibility', () => {
  it('rejects private managed without marketing intent', () => {
    const p = row({ id: '1', broker_id: 'b1', visibility: 'private', featured: false, status: 'rented' });
    expect(isPropertyEligibleForAuction(p, 'b1')).toBe(false);
  });

  it('accepts published marketing listing with sale consent', () => {
    const p = row({
      id: '2',
      broker_id: 'b1',
      visibility: 'public',
      featured: true,
      status: 'for_sale',
      auction_sale_consent_at: '2026-01-01T00:00:00Z',
    });
    expect(isPropertyEligibleForAuction(p, 'b1', 'sale')).toBe(true);
  });

  it('rejects sale listing without consent', () => {
    const p = row({
      id: '2b',
      broker_id: 'b1',
      visibility: 'public',
      featured: true,
      status: 'for_sale',
    });
    expect(isPropertyEligibleForAuction(p, 'b1', 'sale')).toBe(false);
  });

  it('rejects another broker property', () => {
    const p = row({
      id: '3',
      broker_id: 'b2',
      visibility: 'public',
      featured: true,
      status: 'for_sale',
    });
    expect(isPropertyEligibleForAuction(p, 'b1')).toBe(false);
  });

  it('filters list', () => {
    const list = [
      row({ id: 'a', broker_id: 'b1', visibility: 'private', featured: false, status: 'rented' }),
      row({ id: 'b', broker_id: 'b1', visibility: 'public', featured: true, status: 'for_sale' }),
    ];
    const withConsent = list.map((p) =>
      p.id === 'b' ? { ...p, auction_sale_consent_at: '2026-01-01' } : p,
    );
    expect(filterAuctionEligibleProperties(withConsent, 'b1', 'sale').map((p) => p.id)).toEqual(['b']);
  });
});