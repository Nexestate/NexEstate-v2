import { describe, expect, it } from 'vitest';
import { interpretSupportInboundIngestDisabled } from './inboundKillSwitch';

describe('interpretSupportInboundIngestDisabled (fail-closed)', () => {
  it('blocks when env is true', () => {
    expect(interpretSupportInboundIngestDisabled({ envValue: 'true' })).toBe(true);
  });

  it('allows only when env is explicit false and DB missing is not consulted', () => {
    expect(interpretSupportInboundIngestDisabled({ envValue: 'false' })).toBe(false);
  });

  it('blocks when DB row missing and env unset', () => {
    expect(interpretSupportInboundIngestDisabled({ envValue: '', dbRowMissing: true })).toBe(true);
  });

  it('blocks on DB read error even when env unset', () => {
    expect(interpretSupportInboundIngestDisabled({ dbError: true })).toBe(true);
  });

  it('blocks when DB value is not explicit false', () => {
    expect(interpretSupportInboundIngestDisabled({ envValue: '', dbValue: 'true' })).toBe(true);
    expect(interpretSupportInboundIngestDisabled({ envValue: '', dbValue: '' })).toBe(true);
  });

  it('allows only when env false or DB explicit false', () => {
    expect(interpretSupportInboundIngestDisabled({ envValue: '', dbValue: 'false' })).toBe(false);
  });
});