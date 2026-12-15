#!/usr/bin/env node
/** Compare Edge STATIC_PATHS vs generate-public-route-html routes (local inventory). */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const edgeSrc = readFileSync(join(root, 'supabase/functions/public-sitemap/index.ts'), 'utf8');
const meta = JSON.parse(readFileSync(join(root, 'src/data/publicRouteMeta.json'), 'utf8'));

const edgePaths = [...edgeSrc.matchAll(/'(\/[^']*)'/g)]
  .map((m) => m[1])
  .filter((p) => p.startsWith('/') && !p.includes('${'));
const staticBlock = edgeSrc.match(/const STATIC_PATHS = \[([\s\S]*?)\];/)?.[1] ?? '';
const staticOnly = [...staticBlock.matchAll(/'(\/[^']*)'/g)].map((m) => m[1]);

const htmlPaths = meta.map((r) => r.path);

const missingInEdge = htmlPaths.filter((p) => !staticOnly.includes(p));
const extraInEdge = staticOnly.filter((p) => !htmlPaths.includes(p) && p !== '/terms' && p !== '/privacy');

console.log('Edge STATIC_PATHS count:', staticOnly.length);
console.log('publicRouteMeta paths:', htmlPaths.length);
if (missingInEdge.length) console.log('In HTML meta but not Edge static:', missingInEdge);
if (extraInEdge.length) console.log('Edge static not in HTML meta (ok if intentional):', extraInEdge);
if (!missingInEdge.length) console.log('PASS static HTML routes covered by Edge list');