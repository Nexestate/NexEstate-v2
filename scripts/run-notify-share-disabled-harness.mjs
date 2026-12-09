#!/usr/bin/env node
/**
 * PR #35 — isolated notify-share serve, 503 test, controlled teardown.
 * Test pass/fail is independent of serve process exit after intentional SIGTERM.
 */
import { spawn, execSync } from 'node:child_process';
import { existsSync, writeFileSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runNotifyShareDisabledTest } from './test-notify-share-disabled.mjs';
import { LOCAL_API_URL } from './integration-env.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(__dir, '..');
const PR35_REF = process.env.PR35_NOTIFY_REF || 'origin/security/pr3-notify-share-ready';
const READINESS_MS = Number(process.env.NOTIFY_HARNESS_TIMEOUT_MS || 90_000);
const POLL_MS = 750;
const EDGE_CONTAINER = 'supabase_edge_runtime_nexestate-v2';
const ENV_FILE = join(repoRoot, 'supabase', '.env.notify-disabled-test');

function writeEnvFile() {
  writeFileSync(ENV_FILE, 'NOTIFY_SHARE_DISABLED=true\n', { encoding: 'utf8' });
}

function dockerStop(name) {
  try {
    execSync(`docker stop ${name}`, { stdio: 'ignore' });
  } catch {
    /* not running */
  }
}

function syncPr35NotifyCode() {
  execSync(`git checkout ${PR35_REF} -- supabase/functions/notify-share supabase/functions/_shared`, {
    cwd: repoRoot,
    stdio: 'pipe',
  });
}

function restoreNotifyCode() {
  try {
    execSync('git checkout HEAD -- supabase/functions/notify-share', { cwd: repoRoot, stdio: 'pipe' });
  } catch {
    /* best effort */
  }
}

function spawnServe() {
  const isWin = process.platform === 'win32';
  const cmd = isWin ? 'npx.cmd' : 'npx';
  const child = spawn(
    cmd,
    ['supabase', 'functions', 'serve', 'notify-share', '--no-verify-jwt', '--env-file', ENV_FILE],
    {
      cwd: repoRoot,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env },
      shell: isWin,
    },
  );
  return child;
}

async function waitReady(child) {
  const deadline = Date.now() + READINESS_MS;
  let log = '';
  child.stdout?.on('data', (d) => {
    log += d.toString();
  });
  child.stderr?.on('data', (d) => {
    log += d.toString();
  });

  while (Date.now() < deadline) {
    if (log.includes('Serving functions on')) {
      try {
        const res = await fetch(`${LOCAL_API_URL}/functions/v1/notify-share`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{}',
        });
        if (res.status === 503) return { ready: true, log };
      } catch {
        /* connection */
      }
    }
    await new Promise((r) => setTimeout(r, POLL_MS));
  }
  return { ready: false, log };
}

function stopChild(child) {
  return new Promise((resolve) => {
    if (!child || child.killed) {
      resolve('no_process');
      return;
    }
    child.on('exit', () => resolve('stopped'));
    try {
      if (process.platform === 'win32') {
        spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { shell: true, stdio: 'ignore' });
      } else {
        child.kill('SIGTERM');
      }
    } catch {
      resolve('kill_error');
    }
    setTimeout(() => resolve('timeout'), 8_000);
  });
}

function restoreNormalEdge() {
  dockerStop(EDGE_CONTAINER);
  const isWin = process.platform === 'win32';
  const cmd = isWin ? 'npx.cmd' : 'npx';
  const child = spawn(cmd, ['supabase', 'functions', 'serve', '--no-verify-jwt'], {
    cwd: repoRoot,
    detached: true,
    stdio: 'ignore',
    shell: isWin,
  });
  child.unref();
}

async function main() {
  const report = {
    harness: 'PR35_NOTIFY_SHARE_DISABLED',
    pr35_ref: PR35_REF,
    http503: false,
    deliveryLogged: false,
    serverShutdown: 'pending',
    pass: false,
  };

  let serveChild = null;
  try {
    writeEnvFile();
    syncPr35NotifyCode();
    dockerStop(EDGE_CONTAINER);

    serveChild = spawnServe();
    const { ready, log } = await waitReady(serveChild);
    if (!ready) {
      report.serverShutdown = await stopChild(serveChild);
      restoreNotifyCode();
      restoreNormalEdge();
      console.log(JSON.stringify({ ...report, error: 'readiness_timeout', logTail: log.slice(-400) }, null, 2));
      process.exitCode = 1;
      return;
    }

    const test = await runNotifyShareDisabledTest();
    report.http503 = test.status === 503 && test.pass;
    report.disabledPayload = test.disabledPayload;
    report.testBody = test.body;

    const deliverySignal = /RESEND|sendResendEmail|deliver/i.test(log);
    report.deliveryLogged = deliverySignal;
    report.pass = report.http503 && !report.deliveryLogged;

    report.serverShutdown = await stopChild(serveChild);
    serveChild = null;
    dockerStop(EDGE_CONTAINER);
    restoreNotifyCode();
    restoreNormalEdge();

    console.log(JSON.stringify(report, null, 2));
    process.exitCode = report.pass ? 0 : 1;
  } catch (e) {
    if (serveChild) await stopChild(serveChild);
    restoreNotifyCode();
    restoreNormalEdge();
    console.log(JSON.stringify({ ...report, error: String(e), pass: false }, null, 2));
    process.exitCode = 1;
  }
}

main();