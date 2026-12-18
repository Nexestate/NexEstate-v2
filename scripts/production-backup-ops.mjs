#!/usr/bin/env node
/**
 * Local backup health, retention dry-run, and failure log.
 * Never uploads. Never copies Storage objects. Never prints passphrases.
 */
import { appendFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import {
  assertApprovedLocalRoots,
  assertApprovedProjectRef,
} from './lib/backup-destination-guard.mjs';

const RETENTION = { daily: 7, weekly: 4, monthly: 6 };

function logLine(backupRoot, line) {
  const stamp = new Date().toISOString();
  appendFileSync(join(backupRoot, 'backup-ops.log'), `${stamp} ${line}\n`, 'utf8');
}

function listDumpDirs(backupRoot) {
  if (!existsSync(backupRoot)) return [];
  return readdirSync(backupRoot)
    .map((name) => join(backupRoot, name))
    .filter((path) => {
      try {
        return statSync(path).isDirectory() && /^\d{4}-\d{2}-\d{2}T/.test(basename(path));
      } catch {
        return false;
      }
    })
    .sort();
}

function hasManifest(path) {
  return (
    existsSync(join(path, 'MANIFEST.json')) ||
    existsSync(join(path, 'MANIFEST.sha256.json')) ||
    existsSync(join(path, 'manifest.json'))
  );
}

function main() {
  const argv = process.argv.slice(2);
  if (argv.includes('--copy-storage') || argv.includes('--upload')) {
    throw new Error('Storage copy and upload stay blocked until a separate owner approval.');
  }
  assertApprovedProjectRef();
  const { backupRoot, projectRef } = assertApprovedLocalRoots();
  const dumps = listDumpDirs(backupRoot);
  const completeDumps = dumps.filter(hasManifest);
  const latestComplete = completeDumps.at(-1) ?? null;
  const latestAttempt = dumps.at(-1) ?? null;
  const latest = latestComplete ?? latestAttempt;
  const latestAgeHours = latest ? (Date.now() - statSync(latest).mtimeMs) / 36e5 : null;
  const manifestOk = Boolean(latestComplete);
  const incompleteLatest = Boolean(latestAttempt && latestAttempt !== latestComplete);

  const health = {
    projectRef,
    backupRoot,
    dumpCount: dumps.length,
    completeDumpCount: completeDumps.length,
    latest,
    latestAttempt,
    incompleteLatest,
    latestAgeHours,
    manifestPresent: manifestOk,
    retention: RETENTION,
    storageCopy: 'blocked',
  };

  if (!latest || (latestAgeHours != null && latestAgeHours > 36) || !manifestOk) {
    logLine(backupRoot, `FAIL health latest=${latest ?? 'none'} ageHours=${latestAgeHours ?? 'n/a'} manifest=${manifestOk}`);
  } else {
    logLine(backupRoot, `OK health latest=${latest} dumps=${dumps.length} incompleteLatest=${incompleteLatest}`);
  }

  if (argv.includes('--retention-dry-run')) {
    const keep = RETENTION.daily + RETENTION.weekly + RETENTION.monthly;
    const pruneCandidates = dumps.slice(0, Math.max(0, dumps.length - keep));
    console.log(JSON.stringify({ ...health, pruneCandidates, prune: 'dry-run' }, null, 2));
    return;
  }

  console.log(JSON.stringify(health, null, 2));
}

try {
  main();
} catch (err) {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(2);
}
