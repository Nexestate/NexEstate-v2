#!/usr/bin/env node
/**
 * Post-build: route-specific index.html with meta + crawler-visible static main content.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const templatePath = join(dist, 'index.html');
const origin = process.env.PUBLIC_SITE_URL ?? 'https://www.nexestate.co';

const routes = JSON.parse(readFileSync(join(root, 'src/data/publicRouteMeta.json'), 'utf8'));

let template;
try {
  template = readFileSync(templatePath, 'utf8');
} catch {
  console.error('SKIP generate-public-route-html: dist/index.html missing (run vite build first)');
  process.exit(0);
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeAttr(value) {
  return escapeHtml(value);
}

function bodyBlock(route) {
  const h1 = route.h1 ?? route.title.split('|')[0].trim();
  const lead = route.lead ?? route.description;
  const links = (route.links ?? [])
    .map((l) => `<li><a href="${escapeAttr(l.href)}">${escapeHtml(l.label)}</a></li>`)
    .join('');
  const nav = links ? `<nav aria-label="קישורים פנימיים"><ul>${links}</ul></nav>` : '';
  return `<main id="public-static-content" lang="he" dir="rtl">
  <h1>${escapeHtml(h1)}</h1>
  <p>${escapeHtml(lead)}</p>
  ${nav}
  <p><small>תוכן סטטי לזחלנים. לחוויה מלאה נדרש דפדפן מודרני.</small></p>
</main>`;
}

function organizationLd(originUrl) {
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'NexEstate',
    url: originUrl,
  });
}

function injectMeta(html, route) {
  const { path, title, description, robots } = route;
  const canonical = `${origin}${path === '/' ? '/' : path}`;
  let out = html;
  out = out.replace(/<title>[^<]*<\/title>/, `<title>${escapeAttr(title)}</title>`);
  if (out.includes('name="description"')) {
    out = out.replace(
      /<meta name="description" content="[^"]*"/,
      `<meta name="description" content="${escapeAttr(description)}"`,
    );
  }
  if (out.includes('property="og:title"')) {
    out = out.replace(/<meta property="og:title" content="[^"]*"/, `<meta property="og:title" content="${escapeAttr(title)}"`);
    out = out.replace(
      /<meta property="og:description" content="[^"]*"/,
      `<meta property="og:description" content="${escapeAttr(description)}"`,
    );
  }
  if (robots && out.includes('name="robots"')) {
    out = out.replace(/<meta name="robots" content="[^"]*"/, `<meta name="robots" content="${robots}"`);
  }
  if (out.includes('rel="canonical"')) {
    out = out.replace(/<link rel="canonical" href="[^"]*"/, `<link rel="canonical" href="${canonical}"`);
  }
  if (out.includes('property="og:url"')) {
    out = out.replace(/<meta property="og:url" content="[^"]*"/, `<meta property="og:url" content="${canonical}"`);
  }
  const ld = `<script type="application/ld+json">${organizationLd(origin)}</script>`;
  if (!out.includes('application/ld+json')) {
    out = out.replace('</head>', `  ${ld}\n  </head>`);
  }
  const block = bodyBlock(route);
  if (out.includes('<div id="root"></div>')) {
    out = out.replace('<div id="root"></div>', `${block}\n    <div id="root"></div>`);
  }
  return out;
}

let count = 0;
for (const route of routes) {
  const html = injectMeta(template, route);
  const outPath = route.path === '/' ? templatePath : join(dist, route.path.slice(1), 'index.html');
  if (route.path !== '/') {
    mkdirSync(dirname(outPath), { recursive: true });
  }
  writeFileSync(outPath, html, 'utf8');
  count += 1;
}
console.log(`Wrote ${count} public route HTML pages (meta + static main) under dist/`);