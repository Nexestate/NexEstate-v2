import { describe, expect, it } from 'vitest';
import { deriveIntegrationState, PROVIDER_PRESENTATION } from './integrationPresentation';
import { PROVIDERS, type ProviderEntry } from './providerRegistry';

const morning = PROVIDERS.find((p) => p.slug === 'morning')!;
const sms = PROVIDERS.find((p) => p.slug === 'sms')!;
const now = new Date('2026-12-11T10:00:00Z');
const base = { id: '1', provider_slug: 'morning' };

describe('deriveIntegrationState', () => {
  it('coming-soon providers ignore any connection row', () => {
    expect(deriveIntegrationState(sms, { ...base, status: 'connected', last_tested_at: now.toISOString() }, now)).toBe(
      'coming_soon',
    );
  });

  it('no row → not connected', () => {
    expect(deriveIntegrationState(morning, undefined, now)).toBe('not_connected');
  });

  it('connected sandbox vs production', () => {
    const tested = now.toISOString();
    expect(
      deriveIntegrationState(morning, { ...base, status: 'connected', credentials_environment: 'sandbox', last_tested_at: tested }, now),
    ).toBe('sandbox');
    expect(
      deriveIntegrationState(morning, { ...base, status: 'connected', credentials_environment: 'production', last_tested_at: tested }, now),
    ).toBe('connected');
  });

  it('untested or stale connection requires action, never "connected"', () => {
    expect(deriveIntegrationState(morning, { ...base, status: 'connected', credentials_environment: 'production' }, now)).toBe(
      'action_required',
    );
    expect(
      deriveIntegrationState(
        morning,
        { ...base, status: 'connected', credentials_environment: 'production', last_tested_at: '2026-01-01T00:00:00Z' },
        now,
      ),
    ).toBe('action_required');
  });

  it('failed test → error; plain disconnect → not connected', () => {
    expect(deriveIntegrationState(morning, { ...base, status: 'disconnected', last_error: 'bad key' }, now)).toBe('error');
    expect(deriveIntegrationState(morning, { ...base, status: 'error' }, now)).toBe('error');
    expect(deriveIntegrationState(morning, { ...base, status: 'disconnected' }, now)).toBe('not_connected');
  });

  it('unverified "active" stage without evidence is shown as coming soon', () => {
    const fake: ProviderEntry = { ...morning, stage: 'active', evidence: undefined };
    expect(deriveIntegrationState(fake, undefined, now)).toBe('coming_soon');
  });

  it('every registry provider has presentation copy', () => {
    for (const p of PROVIDERS) expect(PROVIDER_PRESENTATION[p.slug]?.description, p.slug).toBeTruthy();
  });
});
