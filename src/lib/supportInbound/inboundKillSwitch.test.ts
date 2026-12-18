import { describe, expect, it } from 'vitest';
import { interpretSupportInboundIngestDisabled } from './inboundKillSwitch';

describe('interpretSupportInboundIngestDisabled (fail-closed)', () => {
  it('blocks when env is true regardless of DB', () => {
    expect(interpretSupportInboundIngestDisabled({ envValue: 'true', dbValue: 'false' })).toBe(true);
  });

  it('does not let env false bypass a missing or non-false DB flag', () => {
    expect(interpretSupportInboundIngestDisabled({ envValue: 'false' })).toBe(true);
    expect(interpretSupportInboundIngestDisabled({ envValue: 'false', dbRowMissing: true })).toBe(true);
    expect(interpretSupportInboundIngestDisabled({ envValue: 'false', dbValue: 'true' })).toBe(true);
  });

  it('blocks when DB row missing and env unset', () => {
    expect(interpretSupportInboundIngestDisabled({ envValue: '', dbRowMissing: true })).toBe(true);
  });

  it('blocks on DB read error even when env is false', () => {
    expect(interpretSupportInboundIngestDisabled({ envValue: 'false', dbError: true, dbValue: 'false' })).toBe(true);
  });

  it('blocks when DB value is not explicit false', () => {
    expect(interpretSupportInboundIngestDisabled({ envValue: '', dbValue: 'true' })).toBe(true);
    expect(interpretSupportInboundIngestDisabled({ envValue: '', dbValue: '' })).toBe(true);
  });

  it('allows only when env is not true and DB is explicit false', () => {
    expect(interpretSupportInboundIngestDisabled({ envValue: '', dbValue: 'false' })).toBe(false);
    expect(interpretSupportInboundIngestDisabled({ envValue: 'false', dbValue: 'false' })).toBe(false);
  });
});
