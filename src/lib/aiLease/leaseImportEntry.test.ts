import { describe, expect, it } from 'vitest';
import { countImportDrafts, leaseImportHref, safeReturnTo } from './leaseImportEntry';
import type { AiLeaseQueueItem } from './mockProcessingPipeline';

describe('safeReturnTo', () => {
  it('accepts broker paths only', () => {
    expect(safeReturnTo('/broker/properties/p1?tab=leases')).toBe('/broker/properties/p1?tab=leases');
    expect(safeReturnTo('https://evil.example')).toBeNull();
    expect(safeReturnTo('//evil.example/broker/')).toBeNull();
    expect(safeReturnTo('/admin/users')).toBeNull();
  });
});

describe('leaseImportHref', () => {
  it('carries property context and a safe return path', () => {
    const href = leaseImportHref({ propertyId: 'p1', returnTo: '/broker/properties/p1?tab=leases' });
    const url = new URL(href, 'https://x');
    expect(url.pathname).toBe('/broker/lease-import');
    expect(url.searchParams.get('property')).toBe('p1');
    expect(url.searchParams.get('returnTo')).toBe('/broker/properties/p1?tab=leases');
  });
});

describe('countImportDrafts', () => {
  const item = (patch: Partial<AiLeaseQueueItem>) => ({ id: Math.random().toString(), status: 'ready', ...patch }) as AiLeaseQueueItem;
  it('counts drafts linked to the property by match, override or start context', () => {
    const items = [
      item({ matchOverrides: { property_id: 'p1' } }),
      item({ contextPropertyId: 'p1' }),
      item({ contextPropertyId: 'p2' }),
      item({ contextPropertyId: 'p1', status: 'duplicate_blocked' }),
    ];
    expect(countImportDrafts(items, 'p1')).toBe(2);
    expect(countImportDrafts(items)).toBe(3);
  });
});
