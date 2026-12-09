import { describe, expect, it } from 'vitest';
import { PROVIDERS, isProviderConnectable, providerStatus, providersByCategory, type ProviderEntry } from './providerRegistry';

describe('provider registry', () => {
  it('no provider is connectable until an adapter is sandbox-tested', () => {
    expect(PROVIDERS.filter(isProviderConnectable)).toEqual([]);
  });

  it('active without evidence is downgraded to coming_soon', () => {
    const fake: ProviderEntry = { slug: 'x', name: 'X', category: 'payments', stage: 'active', capabilities: [] };
    expect(providerStatus(fake)).toBe('coming_soon');
    expect(providerStatus({ ...fake, evidence: { verifiedAt: '2026-12-09', testRef: 'scripts/x.mjs' } })).toBe('active');
  });

  it('lists every approved provider once, Morning first in accounting', () => {
    const slugs = PROVIDERS.map((p) => p.slug);
    for (const s of ['morning', 'icount', 'sumit', 'grow', 'cardcom', 'payplus', 'tranzila']) {
      expect(slugs.filter((x) => x === s)).toHaveLength(1);
    }
    const accounting = providersByCategory().find(([c]) => c === 'accounting')![1];
    expect(accounting[0].slug).toBe('morning');
  });

  it('docs links are https only', () => {
    for (const p of PROVIDERS) {
      if (p.docsUrl) expect(p.docsUrl.startsWith('https://')).toBe(true);
    }
  });
});
