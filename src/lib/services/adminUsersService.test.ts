import { describe, expect, it } from 'vitest';
import {
  adminActionFlashMessage,
  adminAuditActionLabel,
  adminAuditResultLabel,
  BAN_DURATION_OPTIONS,
  computeBanUntilIso,
  computeBanUntilResult,
  formatBanUntilLabel,
  INDEFINITE_BAN_UNTIL,
  isBanShortening,
  isIndefiniteBanUntil,
  isPrivilegedAdminRole,
  MAX_CUSTOM_BAN_DAYS,
  parseCustomBanDays,
  type AdminUserActionResult,
} from './adminUsersService';
import { ROLE_LABELS } from '../roles';

describe('sprint E admin ban helpers', () => {
  it('exposes indefinite ban sentinel', () => {
    expect(INDEFINITE_BAN_UNTIL.startsWith('9999')).toBe(true);
    expect(isIndefiniteBanUntil(INDEFINITE_BAN_UNTIL)).toBe(true);
    expect(formatBanUntilLabel(INDEFINITE_BAN_UNTIL)).toBe('ללא הגבלת זמן');
  });

  it('keeps Hebrew labels for assignable roles', () => {
    for (const role of ['admin', 'broker', 'buyer', 'owner', 'manager'] as const) {
      expect(ROLE_LABELS[role].length).toBeGreaterThan(0);
    }
  });

  it('computes preset ban durations from a locked now without requiring unban', () => {
    const now = Date.parse('2026-12-17T12:00:00.000Z');
    expect(computeBanUntilIso('1', undefined, now)).toBe(
      new Date(now + 1 * 86_400_000).toISOString(),
    );
    expect(computeBanUntilIso('7', undefined, now)).toBe(
      new Date(now + 7 * 86_400_000).toISOString(),
    );
    expect(computeBanUntilIso('30', undefined, now)).toBe(
      new Date(now + 30 * 86_400_000).toISOString(),
    );
    expect(computeBanUntilIso('90', undefined, now)).toBe(
      new Date(now + 90 * 86_400_000).toISOString(),
    );
    expect(computeBanUntilIso('365', undefined, now)).toBe(
      new Date(now + 365 * 86_400_000).toISOString(),
    );
    expect(computeBanUntilIso('custom', 14, now)).toBe(
      new Date(now + 14 * 86_400_000).toISOString(),
    );
    expect(computeBanUntilIso('indefinite', undefined, now)).toBe(INDEFINITE_BAN_UNTIL);
  });

  it('exposes all approved ban duration options', () => {
    const values = BAN_DURATION_OPTIONS.map((o) => o.value);
    expect(values).toEqual(['1', '7', '30', '90', '365', 'custom', 'indefinite']);
  });

  it('validates custom ban days strictly', () => {
    expect(parseCustomBanDays('30')).toEqual({ ok: true, days: 30 });
    expect(parseCustomBanDays(' 7 ')).toEqual({ ok: true, days: 7 });
    expect(parseCustomBanDays('0').ok).toBe(false);
    expect(parseCustomBanDays('-3').ok).toBe(false);
    expect(parseCustomBanDays('1.5').ok).toBe(false);
    expect(parseCustomBanDays('abc').ok).toBe(false);
    expect(parseCustomBanDays('').ok).toBe(false);
    expect(parseCustomBanDays('NaN').ok).toBe(false);
    expect(parseCustomBanDays(String(MAX_CUSTOM_BAN_DAYS + 1)).ok).toBe(false);
    expect(parseCustomBanDays(String(MAX_CUSTOM_BAN_DAYS))).toEqual({
      ok: true,
      days: MAX_CUSTOM_BAN_DAYS,
    });
  });

  it('returns structured errors for invalid ban computation', () => {
    expect(computeBanUntilResult('custom', 'nope').ok).toBe(false);
    expect(computeBanUntilResult('custom', '0').ok).toBe(false);
    expect(computeBanUntilResult('indefinite').ok).toBe(true);
  });

  it('detects ban shortening vs extension', () => {
    const current = '2026-12-24T08:38:47.000Z';
    const shorter = '2026-12-18T08:38:47.000Z';
    const longer = '2027-12-24T08:38:47.000Z';
    expect(isBanShortening(current, shorter)).toBe(true);
    expect(isBanShortening(current, longer)).toBe(false);
    expect(isBanShortening(current, INDEFINITE_BAN_UNTIL)).toBe(false);
    expect(isBanShortening(INDEFINITE_BAN_UNTIL, longer)).toBe(true);
    expect(isBanShortening(null, shorter)).toBe(false);
  });

  it('ignores sub-2s ban expiry drift (no false shorten warning)', () => {
    const current = '2026-12-24T08:38:47.800Z';
    const sameSecondRounded = '2026-12-24T08:38:47.000Z';
    const oneSecondEarlier = '2026-12-24T08:38:46.800Z';
    const clearShorten = '2026-12-24T08:38:44.000Z';
    expect(isBanShortening(current, sameSecondRounded)).toBe(false);
    expect(isBanShortening(current, oneSecondEarlier)).toBe(false);
    expect(isBanShortening(current, clearShorten)).toBe(true);
  });

  it('distinguishes revoke zero-sessions success from failure / unverified', () => {
    const zeroOk: AdminUserActionResult = {
      ok: true,
      sessions_revoked: 0,
      sessions_revoke_status: 'ok',
    };
    expect(adminActionFlashMessage(zeroOk, 'revoke')).toEqual({
      tone: 'success',
      text: 'הפעולה הצליחה: לא נמצאו סשנים פעילים לניתוק.',
    });

    const revoked: AdminUserActionResult = {
      ok: true,
      sessions_revoked: 3,
      sessions_revoke_status: 'ok',
    };
    expect(adminActionFlashMessage(revoked, 'revoke').text).toContain('3');

    const failed: AdminUserActionResult = {
      ok: false,
      partial: true,
      sessions_revoke_failed: true,
      sessions_revoked: 0,
      sessions_revoke_status: 'failed',
    };
    expect(adminActionFlashMessage(failed, 'revoke').tone).toBe('warning');

    const unverified: AdminUserActionResult = {
      ok: true,
      sessions_revoked: 0,
      sessions_revoke_status: 'unknown',
    };
    expect(adminActionFlashMessage(unverified, 'revoke').tone).toBe('warning');
  });

  it('reports partial ban/role session revoke failures clearly', () => {
    const partialBan: AdminUserActionResult = {
      ok: true,
      partial: true,
      sessions_revoke_failed: true,
    };
    expect(adminActionFlashMessage(partialBan, 'ban').tone).toBe('warning');
    expect(adminActionFlashMessage(partialBan, 'role').tone).toBe('warning');
  });

  it('identifies privileged admin roles for owner-only gates', () => {
    expect(isPrivilegedAdminRole('admin')).toBe(true);
    expect(isPrivilegedAdminRole('superadmin')).toBe(true);
    expect(isPrivilegedAdminRole('broker')).toBe(false);
    expect(isPrivilegedAdminRole('buyer')).toBe(false);
  });

  it('translates audit action and result labels for operators', () => {
    expect(adminAuditActionLabel('ban_user')).toBe('חסימת משתמש');
    expect(adminAuditActionLabel('assign_role')).toBe('שינוי תפקיד');
    expect(adminAuditActionLabel('revoke_sessions')).toBe('ניתוק סשנים');
    expect(adminAuditActionLabel('unknown_xyz')).toBe('פעולת מערכת');
    expect(adminAuditResultLabel('success')).toBe('הצלחה');
    expect(adminAuditResultLabel('FAILED')).toBe('נכשל');
  });
});
