import { describe, expect, it } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import {
  assertLocalSupabaseTarget,
  assertProductionSqlApproval,
  assertProductionSqlOwnerAckFile,
  isLocalDbUrl,
  isLocalHost,
  sha256FileHex,
} from './sql-target-guard.mjs';

describe('sql-target-guard', () => {
  it('accepts loopback Supabase URLs only', () => {
    expect(isLocalHost('http://127.0.0.1:54421')).toBe(true);
    expect(isLocalHost('http://localhost:54421')).toBe(true);
    expect(isLocalHost('https://ynpdtbgmbunntckqmcaf.supabase.co')).toBe(false);
  });

  it('accepts local postgres URLs only', () => {
    expect(isLocalDbUrl('postgresql://postgres:postgres@127.0.0.1:54422/postgres')).toBe(true);
    expect(isLocalDbUrl('postgresql://postgres:pass@db.ynpdtbgmbunntckqmcaf.supabase.co:5432/postgres')).toBe(
      false,
    );
  });

  it('rejects non-local targets for local bootstrap guard', () => {
    expect(() =>
      assertLocalSupabaseTarget({ apiUrl: 'https://ynpdtbgmbunntckqmcaf.supabase.co', label: 'bootstrap' }),
    ).toThrow(/Refusing bootstrap/);
  });

  it('blocks production SQL without owner approval token', () => {
    const dir = mkdtempSync(join(tmpdir(), 'nex-sql-guard-'));
    const file = join(dir, 'test.sql');
    writeFileSync(file, '-- hi\n');
    const prev = process.env.NEXESTATE_PRODUCTION_SQL_APPROVAL;
    delete process.env.NEXESTATE_PRODUCTION_SQL_APPROVAL;
    try {
      expect(() =>
        assertProductionSqlApproval({
          projectRef: 'ynpdtbgmbunntckqmcaf',
          version: '20261229100000',
          sqlFileAbsPath: file,
        }),
      ).toThrow(/missing or invalid NEXESTATE_PRODUCTION_SQL_APPROVAL/);
    } finally {
      if (prev !== undefined) process.env.NEXESTATE_PRODUCTION_SQL_APPROVAL = prev;
    }
  });

  it('rejects wrong checksum in approval token', () => {
    const dir = mkdtempSync(join(tmpdir(), 'nex-sql-guard-'));
    const file = join(dir, 'test.sql');
    writeFileSync(file, '-- ok\n');
    const prev = process.env.NEXESTATE_PRODUCTION_SQL_APPROVAL;
    process.env.NEXESTATE_PRODUCTION_SQL_APPROVAL =
      'ynpdtbgmbunntckqmcaf:20261229100000:deadbeef';
    try {
      expect(() =>
        assertProductionSqlApproval({
          projectRef: 'ynpdtbgmbunntckqmcaf',
          version: '20261229100000',
          sqlFileAbsPath: file,
        }),
      ).toThrow(/missing or invalid/);
    } finally {
      if (prev !== undefined) process.env.NEXESTATE_PRODUCTION_SQL_APPROVAL = prev;
      else delete process.env.NEXESTATE_PRODUCTION_SQL_APPROVAL;
    }
  });

  it('blocks production SQL without owner ack file path', () => {
    const dir = mkdtempSync(join(tmpdir(), 'nex-sql-guard-'));
    const file = join(dir, 'test.sql');
    writeFileSync(file, '-- ack\n');
    const prevAck = process.env.NEXESTATE_PRODUCTION_SQL_OWNER_ACK_FILE;
    delete process.env.NEXESTATE_PRODUCTION_SQL_OWNER_ACK_FILE;
    try {
      expect(() => assertProductionSqlOwnerAckFile({ sqlFileAbsPath: file })).toThrow(/OWNER_ACK/);
    } finally {
      if (prevAck !== undefined) process.env.NEXESTATE_PRODUCTION_SQL_OWNER_ACK_FILE = prevAck;
    }
  });

  it('accepts matching production approval token', () => {
    const dir = mkdtempSync(join(tmpdir(), 'nex-sql-guard-'));
    const file = join(dir, 'test.sql');
    writeFileSync(file, '-- ok\n');
    const checksum = sha256FileHex(file);
    const prev = process.env.NEXESTATE_PRODUCTION_SQL_APPROVAL;
    process.env.NEXESTATE_PRODUCTION_SQL_APPROVAL = `ynpdtbgmbunntckqmcaf:20261229100000:${checksum}`;
    try {
      expect(() =>
        assertProductionSqlApproval({
          projectRef: 'ynpdtbgmbunntckqmcaf',
          version: '20261229100000',
          sqlFileAbsPath: file,
        }),
      ).not.toThrow();
    } finally {
      if (prev !== undefined) process.env.NEXESTATE_PRODUCTION_SQL_APPROVAL = prev;
      else delete process.env.NEXESTATE_PRODUCTION_SQL_APPROVAL;
    }
  });
});