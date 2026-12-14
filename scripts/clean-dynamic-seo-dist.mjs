#!/usr/bin/env node
/** Remove generated dynamic public HTML from dist (listings, agents, agencies). Safe before production artifact. */
import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const dist = join(process.cwd(), 'dist');
const dirs = ['market/listing', 'agent', 'agency'];
let removed = 0;
for (const d of dirs) {
  const p = join(dist, d);
  if (existsSync(p)) {
    rmSync(p, { recursive: true, force: true });
    removed += 1;
  }
}
console.log(`clean-dynamic-seo-dist: removed ${removed} dynamic roots from dist/`);