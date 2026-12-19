import { describe, expect, it } from 'vitest';
import { compareAnnexToLease } from './annexCompare';
import { parseLeaseTextToExtraction } from './parseLeaseTextToExtraction';

describe('compareAnnexToLease', () => {
  it('keeps omitted terms unchanged and reports rent delta', () => {
    const extraction = parseLeaseTextToExtraction({
      fileName: 'annex.pdf',
      text: 'נספח הארכה\nדמי שכירות: 11000\nסיום השכירות: 31/12/2028',
      pageCount: 1,
    });
    const { rows, rent } = compareAnnexToLease(extraction, {
      id: 'l1',
      monthly_rent: 10000,
      start_date: '2026-01-01',
      end_date: '2027-12-31',
      deposit: 20000,
    });
    expect(rent?.percentChange).toBeCloseTo(10, 4);
    expect(rows.find((row) => row.field === 'monthly_rent')?.status).toBe('changed');
    expect(rows.find((row) => row.field === 'deposit')?.status).toBe('unchanged');
    expect(rows.find((row) => row.field === 'guarantee_amount')?.status).toBe('unknown');
  });
});
