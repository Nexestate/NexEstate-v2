import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

function findWindowsPgDump() {
  for (const root of ['C:\\Program Files\\PostgreSQL', 'C:\\Program Files (x86)\\PostgreSQL']) {
    if (!existsSync(root)) continue;
    for (const ver of readdirSync(root)) {
      const candidate = join(root, ver, 'bin', 'pg_dump.exe');
      if (existsSync(candidate)) return candidate;
    }
  }
  return null;
}

/** Prefer a local PostgreSQL 17 client; otherwise use the isolated postgres:17 image. Never prints secrets. */
export function resolvePgDump() {
  const local = spawnSync('pg_dump', ['--version'], { encoding: 'utf8', shell: true, windowsHide: true });
  if (local.status === 0) return { kind: 'local', bin: 'pg_dump', version: local.stdout.trim() };
  const win = process.platform === 'win32' ? findWindowsPgDump() : null;
  if (win) {
    const found = spawnSync(win, ['--version'], { encoding: 'utf8', windowsHide: true });
    if (found.status === 0) return { kind: 'local', bin: win, version: found.stdout.trim() };
  }
  const docker = spawnSync('docker', ['run', '--rm', 'postgres:17', 'pg_dump', '--version'], {
    encoding: 'utf8',
    windowsHide: true,
  });
  if (docker.status === 0) return { kind: 'docker', bin: 'docker', version: docker.stdout.trim() };
  return null;
}
