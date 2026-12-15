#!/usr/bin/env node
/**
 * Production build gate: static marketing HTML only — no pre-generated dynamic listing/profile trees.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const dist = join(process.cwd(), 'dist');
const forbidden = [
  join(dist, 'market', 'listing'),
  join(dist, 'agent'),
  join(dist, 'agency'),
];

const found = forbidden.filter((p) => existsSync(p));
if (found.length > 0) {
  console.error('FAIL: synthetic/dynamic SEO paths must not ship in production dist:');
  for (const p of found) console.error(' -', p);
  console.error('Run: node scripts/clean-dynamic-seo-dist.mjs');
  process.exit(1);
}

console.log('PASS: dist contains no dynamic listing/agent/agency HTML trees');