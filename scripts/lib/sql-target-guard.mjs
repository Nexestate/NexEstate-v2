import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { NEXESTATE_PROJECT_REF } from './nexestate-project.mjs';

const AUTOMATION_ENVS = ['CI', 'GITHUB_ACTIONS', 'CURSOR_AGENT', 'AGENT'];

const LOCAL_HOST_RE = /^(127\.0\.0\.1|localhost)(:\d+)?$/;

/** Returns true only for loopback Supabase API / Postgres hosts. */
export function isLocalHost(hostOrUrl) {
  if (!hostOrUrl) return false;
  try {
    if (hostOrUrl.includes('://')) {
      const u = new URL(hostOrUrl);
      return LOCAL_HOST_RE.test(u.hostname);
    }
  } catch {
    /* plain host:port */
  }
  const host = hostOrUrl.replace(/^https?:\/\//, '').split('/')[0];
  return LOCAL_HOST_RE.test(host.split(':')[0]);
}

export function isLocalDbUrl(dbUrl) {
  if (!dbUrl || typeof dbUrl !== 'string') return false;
  return /postgres(ql)?:\/\/[^@]+@(127\.0\.0\.1|localhost):/i.test(dbUrl);
}

/** Fail closed when a local-only script sees a non-local Supabase URL. */
export function assertLocalSupabaseTarget({ apiUrl, dbUrl, label = 'operation' }) {
  if (apiUrl && !isLocalHost(apiUrl)) {
    throw new Error(`Refusing ${label}: non-local Supabase API ${apiUrl}`);
  }
  if (dbUrl && !isLocalDbUrl(dbUrl)) {
    throw new Error(`Refusing ${label}: non-local DB_URL ${dbUrl}`);
  }
}

export function sha256FileHex(absPath) {
  return createHash('sha256').update(readFileSync(absPath)).digest('hex');
}

/**
 * Production SQL apply requires an owner-issued approval token matching:
 *   <project_ref>:<14-digit-version>:<sha256-of-sql-file>
 * SUPABASE_YES / --yes are not sufficient alone.
 */
/**
 * Owner acknowledgement file (outside repo) must contain the same checksum line.
 * Agents must not create this file; owner prepares it manually at release time.
 */
export function assertProductionSqlOwnerAckFile({ sqlFileAbsPath }) {
  const ackPath = process.env.NEXESTATE_PRODUCTION_SQL_OWNER_ACK_FILE?.trim();
  if (!ackPath) {
    const err = new Error(
      'Production SQL blocked: set NEXESTATE_PRODUCTION_SQL_OWNER_ACK_FILE to a path outside the repo ' +
        'containing a line: checksum-sha256=<hex> written by the owner.',
    );
    err.code = 'PRODUCTION_SQL_OWNER_ACK_REQUIRED';
    throw err;
  }
  if (!existsSync(ackPath)) {
    throw new Error(`Production SQL blocked: owner ack file missing at ${ackPath}`);
  }
  const checksum = sha256FileHex(sqlFileAbsPath);
  const body = readFileSync(ackPath, 'utf8');
  if (!body.includes(`checksum-sha256=${checksum}`)) {
    throw new Error('Production SQL blocked: owner ack file checksum does not match migration file');
  }
  for (const key of AUTOMATION_ENVS) {
    if (process.env[key] && process.env.NEXESTATE_ALLOW_AGENT_PRODUCTION_SQL !== '1') {
      throw new Error(
        `Production SQL blocked: ${key}=true — agents cannot authorize production SQL. Owner runs apply locally.`,
      );
    }
  }
}

export function assertProductionSqlApproval({ projectRef, version, sqlFileAbsPath }) {
  if (projectRef !== NEXESTATE_PROJECT_REF) {
    throw new Error(`Refusing production SQL: project ref mismatch (${projectRef})`);
  }
  const checksum = sha256FileHex(sqlFileAbsPath);
  const expected = `${projectRef}:${version}:${checksum}`;
  const actual = process.env.NEXESTATE_PRODUCTION_SQL_APPROVAL?.trim();
  if (actual !== expected || actual.split(':').length !== 3) {
    const err = new Error(
      'Production SQL blocked: missing or invalid NEXESTATE_PRODUCTION_SQL_APPROVAL.\n' +
        `Required exact value:\n${expected}\n` +
        'Owner must issue this token for this migration file only.',
    );
    err.code = 'PRODUCTION_SQL_APPROVAL_REQUIRED';
    err.expectedApproval = expected;
    throw err;
  }
  return { checksum, expected };
}

/** Block mistaken use of production-apply-sql from common agent/automation contexts unless approval is set. */
export function assertProductionSqlHumanGate() {
  if (process.env.NEXESTATE_PRODUCTION_SQL_APPROVAL?.trim()) return;
  if (process.env.CI === 'true' || process.env.GITHUB_ACTIONS === 'true') {
    throw new Error('Production SQL blocked in CI without NEXESTATE_PRODUCTION_SQL_APPROVAL');
  }
}