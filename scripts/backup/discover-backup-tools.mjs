/**
 * Locates pg_dump / pg_restore and local backup bundles without printing secrets.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

function candidatesPgBin() {
  const names = ['pg_dump', 'pg_dump.exe'];
  const dirs = [];
  if (process.platform === 'win32') {
    for (const root of ['C:\\Program Files\\PostgreSQL', 'C:\\Program Files (x86)\\PostgreSQL']) {
      if (!existsSync(root)) continue;
      for (const ver of readdirSync(root)) {
        dirs.push(join(root, ver, 'bin'));
      }
    }
    const scoop = join(homedir(), 'scoop', 'apps', 'postgresql', 'current', 'bin');
    if (existsSync(scoop)) dirs.push(scoop);
  }
  const found = [];
  for (const dir of dirs) {
    for (const n of names) {
      const p = join(dir, n);
      if (existsSync(p)) found.push(p);
    }
  }
  return found;
}

function versionOf(bin) {
  const r = spawnSync(bin, ['--version'], { encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : null;
}

function findBundles() {
  const roots = [
    resolve('backups'),
    resolve('supabase', 'backups'),
    join(homedir(), 'NexEstate-prod-backups'),
    join(homedir(), 'Downloads'),
    join(homedir(), 'Documents'),
  ];
  const hits = [];
  const patterns = [/nexestate.*\.(sql|dump|gz|enc)$/i, /backup.*ynpdtbgmbunntckqmcaf/i];
  for (const root of roots) {
    if (!existsSync(root)) continue;
    let entries = [];
    try {
      entries = readdirSync(root, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      if (!e.isFile()) continue;
      const name = e.name;
      if (!patterns.some((p) => p.test(name))) continue;
      const full = join(root, name);
      try {
        hits.push({ path: full, bytes: statSync(full).size, mtime: statSync(full).mtime.toISOString() });
      } catch {
        /* skip */
      }
    }
  }
  return hits.slice(0, 12);
}

const pathBin = spawnSync(process.platform === 'win32' ? 'where' : 'which', ['pg_dump'], { encoding: 'utf8' });
const onPath = pathBin.status === 0 ? pathBin.stdout.trim().split(/\r?\n/).filter(Boolean) : [];
const discovered = [...new Set([...onPath, ...candidatesPgBin()])];

console.log('[discover-backup] pg_dump candidates:', discovered.length ? discovered.join(' | ') : 'none');
for (const bin of discovered.slice(0, 5)) {
  const v = versionOf(bin);
  if (v) console.log(`  · ${v}`);
}

const supabaseCli = spawnSync('npx', ['supabase', '--version'], { encoding: 'utf8', shell: true });
console.log(
  '[discover-backup] supabase CLI:',
  supabaseCli.status === 0 ? supabaseCli.stdout.trim() : 'not available via npx',
);

const envExample = resolve('supabase', '.env.backup.local.example');
const envLocal = resolve('supabase', '.env.backup.local');
console.log('[discover-backup] env template:', existsSync(envExample) ? envExample : 'missing');
console.log('[discover-backup] env local file:', existsSync(envLocal) ? 'present (not read)' : 'missing');

const bundles = findBundles();
console.log('[discover-backup] local bundle candidates:', bundles.length);
for (const b of bundles) {
  console.log(`  · ${b.bytes} bytes · ${b.mtime} · ${b.path}`);
}

console.log('[discover-backup] next: copy .env.backup.local.example → supabase/.env.backup.local (owner only)');
console.log('[discover-backup] then: node scripts/backup/check-pg-dump-env.mjs');