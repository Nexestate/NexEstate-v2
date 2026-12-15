#!/usr/bin/env node
/**
 * Compare Edge STATIC_PATHS vs public route inventory.
 * Full inventory (HTML meta) may include noindex legal drafts that must NOT be in the sitemap.
 */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const edgeSrc = readFileSync(join(root, 'supabase/functions/public-sitemap/index.ts'), 'utf8');
const meta = JSON.parse(readFileSync(join(root, 'src/data/publicRouteMeta.json'), 'utf8'));

const staticBlock = edgeSrc.match(/const STATIC_PATHS = \[([\s\S]*?)\];/)?.[1] ?? '';
const staticOnly = [...staticBlock.matchAll(/'(\/[^']*)'/g)].map((m) => m[1]);

const htmlPaths = meta.map((r) => r.path);
const indexable = meta.filter((r) => r.sitemap !== false && !(r.robots || '').includes('noindex'));
const indexablePaths = indexable.map((r) => r.path);
const nonIndexable = meta.filter((r) => !indexablePaths.includes(r.path)).map((r) => r.path);

const missingInEdge = indexablePaths.filter((p) => !staticOnly.includes(p));
const extraInEdge = staticOnly.filter((p) => !indexablePaths.includes(p));
const legalInEdge = staticOnly.filter((p) => nonIndexable.includes(p));

console.log('publicRouteMeta inventory:', htmlPaths.length);
console.log('sitemap-indexable paths:', indexablePaths.length);
console.log('noindex / sitemap:false (accessible, excluded):', nonIndexable.join(', ') || '(none)');
console.log('Edge STATIC_PATHS count:', staticOnly.length);

if (legalInEdge.length) {
  console.error('FAIL legal/noindex paths still in Edge STATIC_PATHS:', legalInEdge);
  process.exitCode = 1;
}
if (missingInEdge.length) {
  console.error('FAIL indexable paths missing from Edge:', missingInEdge);
  process.exitCode = 1;
}
if (extraInEdge.length) {
  console.error('FAIL Edge has non-indexable or unknown paths:', extraInEdge);
  process.exitCode = 1;
}
if (!process.exitCode) {
  console.log('PASS inventory', htmlPaths.length, '| sitemap indexable', indexablePaths.length, '| Edge', staticOnly.length);
}
