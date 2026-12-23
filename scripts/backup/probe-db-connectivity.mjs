#!/usr/bin/env node
/**
 * Read-only connectivity probe for NexEstate ynpdtbgmbunntckqmcaf.
 * Does not use or print database passwords.
 */
import { spawnSync } from 'node:child_process';
import { DIRECT_HOST, SESSION_POOLER_HOST } from './lib/db-uri.mjs';

function docker(script) {
  return spawnSync('docker', ['run', '--rm', 'postgres:17', 'bash', '-lc', script], {
    encoding: 'utf8',
    windowsHide: true,
  });
}

function summarize(label, result) {
  const out = `${result.stdout ?? ''}${result.stderr ?? ''}`.trim().replace(/\s+/g, ' ');
  const ok = result.status === 0;
  console.log(`[probe] ${label}: ${ok ? 'ok' : 'fail'}${out ? ` · ${out.slice(0, 180)}` : ''}`);
  return ok;
}

const dockerVersion = spawnSync('docker', ['run', '--rm', 'postgres:17', 'pg_dump', '--version'], {
  encoding: 'utf8',
  windowsHide: true,
});
console.log('[probe] docker postgres:17:', dockerVersion.status === 0 ? dockerVersion.stdout.trim() : 'NOT FOUND');

summarize(
  'direct DNS/TCP 5432',
  docker(
    `getent ahosts ${DIRECT_HOST} | head -n 3; timeout 8 bash -c 'echo >/dev/tcp/${DIRECT_HOST}/5432' && echo tcp_ok`,
  ),
);
summarize(
  'session pooler DNS/TCP 5432',
  docker(
    `getent ahosts ${SESSION_POOLER_HOST} | head -n 3; timeout 8 bash -c 'echo >/dev/tcp/${SESSION_POOLER_HOST}/5432' && echo tcp_ok`,
  ),
);
console.log('[probe] Direct host is IPv6-only on this project. Docker Desktop on this machine cannot reach that IPv6 path.');
console.log('[probe] Session pooler on port 5432 is the approved IPv4 fallback for pg_dump. Transaction pooler :6543 stays rejected.');
