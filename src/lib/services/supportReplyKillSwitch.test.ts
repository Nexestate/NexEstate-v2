import { describe, expect, it } from 'vitest';
import { interpretSupportReplySendDisabled } from './supportReplyKillSwitch';

describe('interpretSupportReplySendDisabled (fail-closed)', () => {
  it('blocks when env is true regardless of DB', () => {
    expect(
      interpretSupportReplySendDisabled({ envValue: 'true', dbValue: 'false' }),
    ).toBe(true);
  });

  it('allows only when env unset/false-ish and DB is explicit false', () => {
    expect(
      interpretSupportReplySendDisabled({ envValue: '', dbValue: 'false' }),
    ).toBe(false);
    expect(
      interpretSupportReplySendDisabled({ envValue: 'false', dbValue: 'false' }),
    ).toBe(false);
  });

  it('blocks when DB row is missing', () => {
    expect(
      interpretSupportReplySendDisabled({ envValue: '', dbRowMissing: true }),
    ).toBe(true);
  });

  it('blocks when DB read errors', () => {
    expect(
      interpretSupportReplySendDisabled({ envValue: '', dbError: true, dbValue: 'false' }),
    ).toBe(true);
  });

  it('blocks when DB value is empty, true, or unknown', () => {
    expect(interpretSupportReplySendDisabled({ dbValue: '' })).toBe(true);
    expect(interpretSupportReplySendDisabled({ dbValue: 'true' })).toBe(true);
    expect(interpretSupportReplySendDisabled({ dbValue: 'maybe' })).toBe(true);
  });
});
