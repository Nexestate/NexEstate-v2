import { describe, expect, it } from 'vitest';
import type { Lease } from '../types/domain';
import { leaseRentDisplayAmount } from './leaseRentDisplay';
import { unitRentDisplayAmount, portfolioIncomeDisplay } from './rentDisplayAggregates';

function lease(partial: Partial<Lease> & Pick<Lease, 'id' | 'monthly_rent'>): Lease {
  return {
    property_id: 'p1',
    tenant_id: 't1',
    tenant_name: 'שוכר',
    start_date: '2025-01-01',
    end_date: '2026-01-01',
    is_active: true,
    include_vat: true,
    vat_rate: 18,
    ...partial,
  };
}

describe('rent display consistency across surfaces', () => {
  it('unit 24 style: managed unit row matches tenant lease detail (gross 4590)', () => {
    const activeLease = lease({
      id: 'l24',
      unit_id: 'u24',
      monthly_rent: 4590,
      unit_monthly_rent: 4590,
    });
    const unit = { id: 'u24', monthly_rent: 4590 };

    expect(unitRentDisplayAmount(unit, [activeLease], true)).toBe(4590);
    expect(leaseRentDisplayAmount(activeLease, true)).toBe(4590);
    expect(unitRentDisplayAmount(unit, [activeLease], false)).toBe(3889.83);
    expect(leaseRentDisplayAmount(activeLease, false)).toBe(3889.83);
  });

  it('import net lease still matches unit card when unit marketing rent is gross', () => {
    const activeLease = lease({
      id: 'l1',
      unit_id: 'u1',
      monthly_rent: 1355.93,
      unit_monthly_rent: 1600,
    });
    const unit = { id: 'u1', monthly_rent: 1600 };
    expect(unitRentDisplayAmount(unit, [activeLease], true)).toBe(1600);
    expect(leaseRentDisplayAmount(activeLease, true)).toBe(1600);
  });

  it('whole-number VAT lease without unit context stays uncertain (no double VAT)', () => {
    const l = lease({ id: 'lx', monthly_rent: 4590, include_vat: true, vat_rate: 18 });
    expect(leaseRentDisplayAmount(l, true)).toBe(4590);
    expect(leaseRentDisplayAmount(l, false)).toBe(4590);
  });

  it('portfolio income uses same per-lease basis as lease rows', () => {
    const leases = [
      lease({
        id: 'l-net',
        monthly_rent: 100,
        monthly_rent_includes_vat: false,
        unit_monthly_rent: 118,
      }),
      lease({ id: 'l-no-vat', monthly_rent: 200, include_vat: false }),
    ];
    expect(portfolioIncomeDisplay(leases, true)).toBe(318);
    expect(portfolioIncomeDisplay(leases, false)).toBe(300);
  });

  it('lease with unit_id only enriched from join matches unit table', () => {
    const fromApi = lease({
      id: 'l10',
      unit_id: 'u10',
      monthly_rent: 1110,
      unit_monthly_rent: 1110,
    });
    const unit = { id: 'u10', monthly_rent: 1110 };
    expect(leaseRentDisplayAmount(fromApi, true)).toBe(unitRentDisplayAmount(unit, [fromApi], true));
  });
});