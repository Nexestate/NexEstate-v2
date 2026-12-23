import { describe, expect, it } from 'vitest';
import { parseLeaseTextToExtraction } from './parseLeaseTextToExtraction';
import { explainMatch, rankTenantMatches, rankUnitMatches, uniqueTop } from './matchLeaseRecords';
import type { AiLeaseMatchCatalog } from './liveMatchCatalog';

const catalog: AiLeaseMatchCatalog = {
  properties: [{ id: 'p1', title: 'רוטשילד 12', address: 'רוטשילד 12', city: 'תל אביב' }],
  units: [{ id: 'u1', property_id: 'p1', label: 'משרד 4', unit_number: '4', floor: 2, area_sqm: 80 }],
  tenants: [
    {
      id: 't1',
      property_id: 'p1',
      full_name: 'נועה לוי',
      id_number: '123456789',
      phone: '0501112233',
      email: 'noa@example.com',
      company_name: 'לוי בע״מ',
      company_number: '515151515',
    },
    {
      id: 't2',
      property_id: 'p1',
      full_name: 'נועה לוי כהן',
      phone: '0500000000',
    },
  ],
  leases: [],
};

describe('matchLeaseRecords', () => {
  it('ranks tenant by id number over similar names', () => {
    const extraction = parseLeaseTextToExtraction({
      fileName: 'lease.pdf',
      text: 'השוכר: נועה לוי\nת.ז.: 123456789\nטלפון: 050-1112233\nדמי שכירות: 8000',
      pageCount: 1,
    });
    const ranked = rankTenantMatches(extraction, catalog.tenants);
    expect(uniqueTop(ranked)?.row.id).toBe('t1');
    expect(explainMatch(catalog, extraction)).toContain('תעודת זהות');
    expect(explainMatch(catalog, extraction)).toContain('שוכר:');
  });

  it('does not auto-pick when two tenants share the same score', () => {
    const extraction = parseLeaseTextToExtraction({
      fileName: 'lease.pdf',
      text: 'השוכר: נועה\nדמי שכירות: 8000',
      pageCount: 1,
    });
    const ranked = rankTenantMatches(
      { ...extraction, tenant_hint: { ...extraction.tenant_hint, display_name: 'נועה לוי' } },
      [
        { id: 'a', property_id: 'p1', full_name: 'נועה לוי' },
        { id: 'b', property_id: 'p1', full_name: 'נועה לוי' },
      ],
    );
    expect(uniqueTop(ranked)).toBeNull();
  });

  it('ranks a partial company name and keeps identifier matches stronger', () => {
    const extraction = parseLeaseTextToExtraction({
      fileName: 'lease.pdf',
      text: 'השוכר: ד.ט. אמרטק אלקטרוניקה בע״מ\nח.פ.: 514987654',
      pageCount: 1,
    });
    const ranked = rankTenantMatches(extraction, [
      {
        id: 'amartek',
        property_id: 'p1',
        full_name: 'אמרטק',
        company_name: 'אמרטק',
        company_number: '514987654',
      },
      { id: 'other', property_id: 'p1', full_name: 'אמרטק שירותים' },
    ]);
    expect(ranked[0]?.row.id).toBe('amartek');
    expect(ranked[0]?.score).toBeGreaterThan(ranked[1]?.score ?? 0);
  });

  it('does not treat a large area gap as a certain unit match', () => {
    const extraction = parseLeaseTextToExtraction({
      fileName: 'lease.pdf',
      text: 'שטח נטו 80 מ"ר\nקומה 2\nדמי שכירות: 8000',
      pageCount: 1,
    });
    const ranked = rankUnitMatches(extraction, [
      { id: 'small', property_id: 'p1', label: 'מחסן', floor: 2, area_sqm: 20 },
      { id: 'fit', property_id: 'p1', label: 'משרד', floor: 2, area_sqm: 80 },
    ]);
    expect(ranked[0]?.row.id).toBe('fit');
    expect(ranked.find((row) => row.row.id === 'small')?.score ?? 0).toBeLessThan(25);
  });
});
