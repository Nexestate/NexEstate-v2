import { describe, expect, it } from 'vitest';
import {
  decideUatRecipientSend,
  normalizeAllowlistEmail,
  parseUatAllowlist,
  parseUatMaxSends,
} from './supportReplyUatAllowlist';

describe('supportReplyUatAllowlist', () => {
  it('normalizes and rejects malformed emails', () => {
    expect(normalizeAllowlistEmail('  Test@Example.COM ')).toBe('test@example.com');
    expect(normalizeAllowlistEmail('not-an-email')).toBeNull();
    expect(normalizeAllowlistEmail('a@')).toBeNull();
    expect(normalizeAllowlistEmail('@b.com')).toBeNull();
    expect(normalizeAllowlistEmail('a@b.com,c@d.com')).toBeNull();
  });

  it('parses allowlist lists fail-closed on empty', () => {
    expect(parseUatAllowlist(null).emails).toEqual([]);
    expect(parseUatAllowlist('').emails).toEqual([]);
    expect(parseUatAllowlist('uat@nexestate.co').emails).toEqual(['uat@nexestate.co']);
    expect(parseUatAllowlist('A@x.com; b@x.com\nc@x.com').emails).toEqual([
      'a@x.com',
      'b@x.com',
      'c@x.com',
    ]);
  });

  it('defaults max sends to 1 and rejects invalid budget', () => {
    expect(parseUatMaxSends(null).max).toBe(1);
    expect(parseUatMaxSends('2').max).toBe(2);
    expect(parseUatMaxSends('nope')).toEqual({ max: 0, error: true });
  });

  it('denies when allowlist missing/empty/error', () => {
    expect(
      decideUatRecipientSend({
        recipientEmail: 'uat@nexestate.co',
        allowlistRaw: null,
        allowlistMissing: true,
      }).reason,
    ).toBe('allowlist_missing');
    expect(
      decideUatRecipientSend({
        recipientEmail: 'uat@nexestate.co',
        allowlistRaw: '',
      }).reason,
    ).toBe('allowlist_empty');
    expect(
      decideUatRecipientSend({
        recipientEmail: 'uat@nexestate.co',
        allowlistRaw: 'x',
        allowlistError: true,
      }).reason,
    ).toBe('config_error');
  });

  it('allows only exact allowlisted recipient and enforces one-shot budget', () => {
    const base = {
      allowlistRaw: 'uat@nexestate.co',
      recipientEmail: 'UAT@nexestate.co',
      maxSendsRaw: '1',
      successfulSendCount: 0,
    };
    expect(decideUatRecipientSend(base)).toMatchObject({
      allowed: true,
      reason: 'allowed',
      normalizedRecipient: 'uat@nexestate.co',
    });
    expect(
      decideUatRecipientSend({
        ...base,
        recipientEmail: 'customer@example.com',
      }).reason,
    ).toBe('recipient_not_allowlisted');
    expect(
      decideUatRecipientSend({
        ...base,
        successfulSendCount: 1,
      }).reason,
    ).toBe('budget_exhausted');
  });
});
