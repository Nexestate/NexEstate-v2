#!/usr/bin/env node
/** Verify built dist HTML contains title, description, h1 — no HTTP server required. */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const dist = join(process.cwd(), 'dist');
const routes = JSON.parse(readFileSync(join(process.cwd(), 'src/data/publicRouteMeta.json'), 'utf8'));

let ok = 0;
let fail = 0;

for (const route of routes) {
  const file = route.path === '/' ? join(dist, 'index.html') : join(dist, route.path.slice(1), 'index.html');
  if (!existsSync(file)) {
    console.error('MISSING', route.path);
    fail += 1;
    continue;
  }
  const html = readFileSync(file, 'utf8');
  const canonical = `https://www.nexestate.co${route.path === '/' ? '/' : route.path}`;
  const checks = [
    () => html.includes(`<title>${route.title}</title>`) || html.includes(route.title),
    () => html.includes(route.description.slice(0, 40)),
    () => html.includes('id="public-static-content"'),
    () => html.includes('<h1>'),
    () => html.includes(`rel="canonical" href="${canonical}"`),
    () => !route.robots || html.includes(`name="robots" content="${route.robots}"`),
  ];
  if (checks.every((c) => c())) {
    ok += 1;
  } else {
    console.error('INCOMPLETE', route.path);
    fail += 1;
  }
}

console.log(`public-seo verify: ${ok} ok, ${fail} fail`);
process.exit(fail > 0 ? 1 : 0);