#!/usr/bin/env node
/**
 * OPTIONAL — never part of default `npm run build`.
 *
 * Local QA only: NEXESTATE_DYNAMIC_SEO_MODE=local + 127.0.0.1 Supabase.
 * Production (owner-approved pipeline only): NEXESTATE_DYNAMIC_SEO_MODE=production +
 *   NEXESTATE_DYNAMIC_SEO_PROJECT_REF=ynpdtbgmbunntckqmcaf +
 *   ALLOW_DYNAMIC_SEO_REMOTE=1 + authorized URL/anon.
 *
 * Reads public_* views only. Unpublished rows never returned by views.
 * Stale files: each deploy must use a clean dist or run scripts/clean-dynamic-seo-dist.mjs first.
 */
import { createClient } from '@supabase/supabase-js';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const APPROVED_PROD_REF = 'ynpdtbgmbunntckqmcaf';
const mode = process.env.NEXESTATE_DYNAMIC_SEO_MODE ?? '';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const templatePath = join(dist, 'index.html');
const origin = (process.env.PUBLIC_SITE_URL ?? 'https://www.nexestate.co').replace(/\/$/, '');

if (!mode) {
  console.log('SKIP dynamic SEO: set NEXESTATE_DYNAMIC_SEO_MODE=local|production (not run from default build)');
  process.exit(0);
}

const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const anon = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;

if (!url || !anon) {
  console.error('ABORT: missing Supabase URL/anon for dynamic SEO');
  process.exit(1);
}

const isLocal = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?/.test(url);

if (mode === 'local') {
  if (!isLocal) {
    console.error('ABORT: local dynamic SEO requires 127.0.0.1/localhost Supabase');
    process.exit(1);
  }
} else if (mode === 'production') {
  if (process.env.NEXESTATE_DYNAMIC_SEO_PROJECT_REF !== APPROVED_PROD_REF) {
    console.error(`ABORT: production dynamic SEO requires NEXESTATE_DYNAMIC_SEO_PROJECT_REF=${APPROVED_PROD_REF}`);
    process.exit(1);
  }
  if (process.env.ALLOW_DYNAMIC_SEO_REMOTE !== '1') {
    console.error('ABORT: production dynamic SEO requires ALLOW_DYNAMIC_SEO_REMOTE=1');
    process.exit(1);
  }
  if (isLocal) {
    console.error('ABORT: production mode cannot use localhost URL');
    process.exit(1);
  }
} else {
  console.error('ABORT: invalid NEXESTATE_DYNAMIC_SEO_MODE');
  process.exit(1);
}

let template;
try {
  template = readFileSync(templatePath, 'utf8');
} catch {
  console.error('ABORT: dist/index.html missing — run vite build first');
  process.exit(1);
}

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function inject(path, title, description, h1, lead, jsonLd) {
  const canonical = `${origin}${path}`;
  let out = template;
  out = out.replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`);
  out = out.replace(/<meta name="description" content="[^"]*"/, `<meta name="description" content="${esc(description)}"`);
  out = out.replace(/<link rel="canonical" href="[^"]*"/, `<link rel="canonical" href="${esc(canonical)}"`);
  out = out.replace(/<meta property="og:title" content="[^"]*"/, `<meta property="og:title" content="${esc(title)}"`);
  out = out.replace(
    /<meta property="og:description" content="[^"]*"/,
    `<meta property="og:description" content="${esc(description)}"`,
  );
  out = out.replace(/<meta property="og:url" content="[^"]*"/, `<meta property="og:url" content="${esc(canonical)}"`);
  const block = `<main id="public-static-content" lang="he" dir="rtl"><h1>${esc(h1)}</h1><p>${esc(lead)}</p></main>`;
  out = out.replace('<div id="root"></div>', `${block}\n    <div id="root"></div>`);
  if (jsonLd) {
    const tag = `<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>`;
    out = out.replace('</head>', `  ${tag}\n  </head>`);
  }
  return out;
}

function writeHtml(relativePath, html) {
  const outPath = join(dist, relativePath, 'index.html');
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, html, 'utf8');
}

const client = createClient(url, anon, { auth: { persistSession: false } });
let count = 0;

const { data: listings } = await client
  .from('public_marketing_listings')
  .select('id, title, listing_type, price, city, published_at')
  .limit(5000);

for (const row of listings ?? []) {
  const path = `/market/listing/${row.id}`;
  const title = `${row.title} | NexEstate`;
  const desc = `${row.listing_type === 'rent' ? 'השכרה' : 'מכירה'}${row.city ? ` ב${row.city}` : ''}`;
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'RealEstateListing',
    name: row.title,
    url: `${origin}${path}`,
    offers: row.price ? { '@type': 'Offer', price: row.price, priceCurrency: 'ILS' } : undefined,
  };
  writeHtml(path.slice(1), inject(path, title, desc, row.title, desc, ld));
  count += 1;
}

const { data: brokers } = await client.from('public_broker_profiles').select('slug, display_name, bio').limit(5000);
for (const row of brokers ?? []) {
  if (!row.slug) continue;
  const path = `/agent/${encodeURIComponent(row.slug)}`;
  const name = row.display_name ?? row.slug;
  writeHtml(
    path.slice(1),
    inject(path, `${name} | מתווך | NexEstate`, row.bio?.slice(0, 160) ?? name, name, row.bio?.slice(0, 280) ?? name, {
      '@context': 'https://schema.org',
      '@type': 'RealEstateAgent',
      name,
      url: `${origin}${path}`,
    }),
  );
  count += 1;
}

const { data: agencies } = await client.from('public_agency_profiles').select('slug, name, description').limit(5000);
for (const row of agencies ?? []) {
  if (!row.slug) continue;
  const path = `/agency/${encodeURIComponent(row.slug)}`;
  const name = row.name ?? row.slug;
  writeHtml(
    path.slice(1),
    inject(path, `${name} | משרד תיווך | NexEstate`, row.description?.slice(0, 160) ?? name, name, row.description?.slice(0, 280) ?? name, {
      '@context': 'https://schema.org',
      '@type': 'RealEstateAgent',
      name,
      url: `${origin}${path}`,
    }),
  );
  count += 1;
}

console.log(`Dynamic SEO (${mode}): wrote ${count} pages under dist/ from public_* views`);