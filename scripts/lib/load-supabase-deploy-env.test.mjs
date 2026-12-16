import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { describe, expect, it, afterEach } from 'vitest';
import {
  parseAccessTokenFromText,
  resolveDeployAccessToken,
  buildSupabaseDeployEnv,
  LEGACY_REPO_DEPLOY_ENV_FILE,
} from './load-supabase-deploy-env.mjs';

const temps = [];

function tempCred(contents) {
  const dir = mkdtempSync(join(tmpdir(), 'nexestate-cred-'));
  temps.push(dir);
  const file = join(dir, 'supabase.env');
  writeFileSync(file, contents, 'utf8');
  return file;
}

afterEach(() => {
  while (temps.length) {
    try {
      rmSync(temps.pop(), { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  }
});

describe('parseAccessTokenFromText', () => {
  it('parses KEY=value with optional quotes', () => {
    expect(parseAccessTokenFromText('SUPABASE_ACCESS_TOKEN=sbp_abc123xyz')).toBe('sbp_abc123xyz');
    expect(parseAccessTokenFromText('SUPABASE_ACCESS_TOKEN="sbp_quoted"')).toBe('sbp_quoted');
    expect(parseAccessTokenFromText("SUPABASE_ACCESS_TOKEN='sbp_single'")).toBe('sbp_single');
  });

  it('parses raw sbp_ line and ignores comments', () => {
    const raw = '# comment\n\nsbp_rawtokenvalue001\n';
    expect(parseAccessTokenFromText(raw)).toBe('sbp_rawtokenvalue001');
  });

  it('prefers KEY=value over a later raw line', () => {
    const raw = 'SUPABASE_ACCESS_TOKEN=sbp_from_key\nsbp_from_raw\n';
    expect(parseAccessTokenFromText(raw)).toBe('sbp_from_key');
  });

  it('returns empty for blank input', () => {
    expect(parseAccessTokenFromText('')).toBe('');
    expect(parseAccessTokenFromText('# only comment\n')).toBe('');
  });
});

describe('resolveDeployAccessToken / buildSupabaseDeployEnv', () => {
  it('uses env token and does not require owner file', () => {
    const r = resolveDeployAccessToken({
      SUPABASE_ACCESS_TOKEN: 'sbp_from_env_token_value',
      NEXESTATE_OWNER_DEPLOY_ENV_FILE: join(tmpdir(), 'missing-owner.env'),
    });
    expect(r.source).toBe('env');
    expect(r.token).toBe('sbp_from_env_token_value');
  });

  it('loads owner file when env is empty (KEY= format)', () => {
    const file = tempCred('SUPABASE_ACCESS_TOKEN=sbp_owner_file_token\n');
    const r = resolveDeployAccessToken({
      SUPABASE_ACCESS_TOKEN: '',
      NEXESTATE_OWNER_DEPLOY_ENV_FILE: file,
    });
    expect(r.source).toBe('owner-file');
    expect(r.token).toBe('sbp_owner_file_token');
    expect(r.path).toBe(file);
  });

  it('loads owner file with raw sbp_ token', () => {
    const file = tempCred('sbp_raw_owner_only_token\n');
    const r = resolveDeployAccessToken({
      NEXESTATE_OWNER_DEPLOY_ENV_FILE: file,
    });
    expect(r.token).toBe('sbp_raw_owner_only_token');
  });

  it('prefers env over owner file (no silent override from disk)', () => {
    const file = tempCred('SUPABASE_ACCESS_TOKEN=sbp_should_not_win\n');
    const r = resolveDeployAccessToken({
      SUPABASE_ACCESS_TOKEN: 'sbp_powershell_inherited',
      NEXESTATE_OWNER_DEPLOY_ENV_FILE: file,
    });
    expect(r.source).toBe('env');
    expect(r.token).toBe('sbp_powershell_inherited');
  });

  it('throws when owner file missing and env empty', () => {
    expect(() =>
      resolveDeployAccessToken({
        SUPABASE_ACCESS_TOKEN: '',
        NEXESTATE_OWNER_DEPLOY_ENV_FILE: join(tmpdir(), `no-such-${Date.now()}.env`),
      }),
    ).toThrow(/Missing owner credential file/);
  });

  it('buildSupabaseDeployEnv strips MCP token and never uses legacy repo path as source', () => {
    const file = tempCred('SUPABASE_ACCESS_TOKEN=sbp_build_env_token\n');
    const { env, tokenSource, legacyRepoFileIgnored } = buildSupabaseDeployEnv({
      SUPABASE_ACCESS_TOKEN: '',
      NEXESTATE_OWNER_DEPLOY_ENV_FILE: file,
      NEXESTATE_SUPABASE_MCP_TOKEN: 'should-be-removed',
      PATH: process.env.PATH,
    });
    expect(tokenSource).toBe('owner-file');
    expect(env.SUPABASE_ACCESS_TOKEN).toBe('sbp_build_env_token');
    expect(env.NEXESTATE_SUPABASE_MCP_TOKEN).toBeUndefined();
    expect(typeof legacyRepoFileIgnored).toBe('boolean');
    expect(LEGACY_REPO_DEPLOY_ENV_FILE.includes('.env.deploy.local')).toBe(true);
  });
});
