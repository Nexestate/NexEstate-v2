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
});