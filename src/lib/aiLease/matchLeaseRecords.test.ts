import { describe, expect, it } from 'vitest';
import { parseLeaseTextToExtraction } from './parseLeaseTextToExtraction';
import { explainMatch, rankTenantMatches, uniqueTop } from './matchLeaseRecords';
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
});
