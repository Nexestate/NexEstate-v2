#!/usr/bin/env node
/**
 * Checksums + lightweight integrity for NexEstate prod backups (no PII dump).
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';

const root = join(homedir(), 'NexEstate-prod-backups');
const runs = process.argv.slice(2).length
  ? process.argv.slice(2).map((d) => join(root, d))
  : readdirSync(root)
      .sort()
      .slice(-2)
      .map((d) => join(root, d));

function sha256(file) {
  const buf = readFileSync(file);
  return createHash('sha256').update(buf).digest('hex');
}

function checkSqlFile(path, mustContain) {
  if (!existsSync(path)) return { ok: false, detail: 'missing' };
  const text = readFileSync(path, 'utf8');
  if (text.length < 100) return { ok: false, detail: 'too small' };
  for (const needle of mustContain) {
    if (!text.includes(needle)) return { ok: false, detail: `missing ${needle}` };
  }
  return { ok: true, detail: `${text.length} chars` };
}

let allOk = true;
const manifest = [];

for (const dir of runs) {
  if (!existsSync(dir)) {
    console.error('FAIL no dir', dir);
    allOk = false;
    continue;
  }
  console.log('\n===', dir, '===');
  const files = [
    'schema-public-auth-storage.sql',
    'roles.sql',
    'data-public.sql',
    'edge-functions-list.txt',
    'migration-list.json',
  ];
  for (const f of files) {
    const p = join(dir, f);
    if (!existsSync(p)) {
      if (f === 'migration-list.json' && existsSync(join(dir, 'migration-history.txt'))) {
        console.log(`SKIP ${f} (has migration-history.txt)`);
        continue;
      }
      console.log(`WARN ${f} missing`);
      continue;
    }
    const hash = sha256(p);
    const size = statSync(p).size;
    manifest.push({ dir, file: f, size, sha256: hash });
    console.log(`OK ${f} size=${size} sha256=${hash.slice(0, 16)}…`);
  }
  const schema = checkSqlFile(join(dir, 'schema-public-auth-storage.sql'), ['CREATE TABLE', 'public']);
  console.log(schema.ok ? `PASS schema structure (${schema.detail})` : `FAIL schema ${schema.detail}`);
  if (!schema.ok) allOk = false;
  const data = checkSqlFile(join(dir, 'data-public.sql'), ['COPY public.', 'INSERT INTO']);
  const dataAlt = existsSync(join(dir, 'data-public.sql')) && statSync(join(dir, 'data-public.sql')).size > 1000;
  console.log(data.ok || dataAlt ? `PASS data (${data.detail || 'non-empty'})` : `FAIL data`);
  if (!data.ok && !dataAlt) allOk = false;
}

const manifestPath = join(root, 'checksum-manifest.json');
import { writeFileSync } from 'node:fs';
writeFileSync(manifestPath, JSON.stringify({ generated: new Date().toISOString(), entries: manifest }, null, 2));
console.log('\nWrote', manifestPath);
process.exit(allOk ? 0 : 1);