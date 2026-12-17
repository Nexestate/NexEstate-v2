/**
 * S4 dev toolkit tests — no network, no production DB.
 * Usage: BACKUP_PASSPHRASE=... node scripts/backup/backup-s4.test.mjs
 */
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import {
  decryptBuffer,
  encryptBuffer,
  MAGIC,
  requirePassphrase,
} from './lib/crypto-backup.mjs';

const SYNTHETIC_DEV_PASS = 'nexestate-s4-synthetic-fixture-dev-only';
const repoRoot = join(import.meta.dirname, '../..');
const fixtureSql = join(repoRoot, 'fixtures/backup/synthetic/sample.sql');
const fixtureEnc = join(repoRoot, 'fixtures/backup/synthetic/sample.sql.enc');
const manifestPath = join(repoRoot, 'fixtures/backup/synthetic/MANIFEST.json');

let failed = 0;
const pass = (l) => console.log(`PASS ${l}`);
const fail = (l, d = '') => {
  console.log(`FAIL ${l}${d ? ` — ${d}` : ''}`);
  failed += 1;
};

const envPass = process.env.BACKUP_PASSPHRASE?.trim();
if (!envPass) {
  process.env.BACKUP_PASSPHRASE = SYNTHETIC_DEV_PASS;
  pass('defaulted BACKUP_PASSPHRASE to synthetic dev fixture value');
}

let passphrase;
try {
  passphrase = requirePassphrase();
} catch (e) {
  fail('requirePassphrase', e.message);
  process.exit(1);
}

// roundtrip
const dir = mkdtempSync(join(tmpdir(), 'nex-s4-'));
try {
  const plain = Buffer.from(`NEXESTATE_S4_SYNTHETIC roundtrip ${Date.now()}`);
  const enc = encryptBuffer(plain, passphrase);
  if (!enc.subarray(0, MAGIC.length).equals(MAGIC)) fail('magic bytes');
  else pass('encrypt magic NXBK1');
  const dec = decryptBuffer(enc, passphrase);
  if (!dec.equals(plain)) fail('roundtrip plaintext');
  else pass('encrypt/decrypt roundtrip');
} finally {
  rmSync(dir, { recursive: true, force: true });
}

// committed fixture + manifest
try {
  const plain = readFileSync(fixtureSql);
  const enc = readFileSync(fixtureEnc);
  const dec = decryptBuffer(enc, passphrase);
  const plainHash = createHash('sha256').update(plain).digest('hex');
  const decHash = createHash('sha256').update(dec).digest('hex');
  if (plainHash !== decHash) fail('fixture decrypt hash');
  else pass('fixture sample.sql.enc decrypt');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  if (manifest.plaintext_sha256 !== plainHash) fail('MANIFEST plaintext_sha256');
  else pass('MANIFEST plaintext_sha256');
  const encHash = createHash('sha256').update(enc).digest('hex');
  if (manifest.encrypted_sha256 !== encHash) fail('MANIFEST encrypted_sha256');
  else pass('MANIFEST encrypted_sha256');
} catch (e) {
  fail('fixture files', e.message);
}

const node = process.execPath;
const runScript = (script, args, extraEnv = {}) => {
  const r = spawnSync(node, [script, ...args], {
    cwd: repoRoot,
    env: { ...process.env, ...extraEnv },
    encoding: 'utf8',
  });
  return r;
};

const verify = runScript(
  join(repoRoot, 'scripts/backup/verify-backup-artifact.mjs'),
  [fixtureEnc, manifestPath],
);
if (verify.status !== 0) fail('verify-backup-artifact.mjs', verify.stderr || verify.stdout);
else pass('verify-backup-artifact.mjs CLI');

const drill = runScript(join(repoRoot, 'scripts/backup/restore-synthetic-drill.mjs'), []);
if (drill.status !== 0) fail('restore-synthetic-drill.mjs', drill.stderr || drill.stdout);
else pass('restore-synthetic-drill.mjs CLI');

// encrypt-file CLI
const tmpIn = join(tmpdir(), `nex-s4-in-${process.pid}.txt`);
const tmpEnc = join(tmpdir(), `nex-s4-enc-${process.pid}.bin`);
const tmpOut = join(tmpdir(), `nex-s4-out-${process.pid}.txt`);
try {
  writeFileSync(tmpIn, 'cli smoke');
  const encCli = runScript(join(repoRoot, 'scripts/backup/encrypt-file.mjs'), [
    'encrypt',
    tmpIn,
    tmpEnc,
  ]);
  if (encCli.status !== 0) fail('encrypt-file encrypt', encCli.stderr);
  else pass('encrypt-file encrypt');
  const decCli = runScript(join(repoRoot, 'scripts/backup/encrypt-file.mjs'), [
    'decrypt',
    tmpEnc,
    tmpOut,
  ]);
  if (decCli.status !== 0) fail('encrypt-file decrypt', decCli.stderr);
  else if (readFileSync(tmpOut, 'utf8') !== 'cli smoke') fail('encrypt-file roundtrip content');
  else pass('encrypt-file decrypt');
} finally {
  for (const p of [tmpIn, tmpEnc, tmpOut]) {
    try {
      rmSync(p, { force: true });
    } catch {
      /* ignore */
    }
  }
}

console.log(failed === 0 ? '\nALL PASS (backup S4 dev)' : `\n${failed} FAIL`);
process.exit(failed ? 1 : 0);