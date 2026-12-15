import { createClient } from 'npm:@supabase/supabase-js@2';

// Public pages only. Data comes from the anon-readable public_* views, so anything
// unpublished (or managed/private) can never appear here.
const STATIC_PATHS = [
  '/',
  '/market',
  '/reels',
  '/auctions',
  '/deals',
  '/opportunities',
  '/calculator',
  '/prices',
  '/solutions',
  '/solutions/brokers',
  '/solutions/agencies',
  '/solutions/owners',
  '/solutions/managers',
  '/solutions/buyers',
  '/contact',
  '/help',
  // Legal drafts stay public URLs but are noindex + omitted until owner legal approval.
];
const MAX_ROWS = 5000;

type Entry = { path: string; lastmod?: string | null };

function xmlEscape(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function buildSitemap(origin: string, entries: Entry[]): string {
  const urls = entries
    .map((e) => {
      const lastmod = e.lastmod ? `<lastmod>${e.lastmod.slice(0, 10)}</lastmod>` : '';
      return `<url><loc>${xmlEscape(origin + e.path)}</loc>${lastmod}</url>`;
    })
    .join('');
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`;
}

Deno.serve(async () => {
  const origin = (Deno.env.get('PUBLIC_SITE_URL') ?? 'https://www.nexestate.co').replace(/\/$/, '');
  const url = Deno.env.get('SUPABASE_URL');
  const anon = Deno.env.get('SUPABASE_ANON_KEY');
  const entries: Entry[] = STATIC_PATHS.map((path) => ({ path }));

  if (url && anon) {
    const client = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
    const [listings, brokers, agencies] = await Promise.all([
      client.from('public_marketing_listings').select('id, published_at').limit(MAX_ROWS),
      client.from('public_broker_profiles').select('slug, published_at').limit(MAX_ROWS),
      client.from('public_agency_profiles').select('slug, published_at').limit(MAX_ROWS),
    ]);
    for (const r of listings.data ?? []) entries.push({ path: `/market/listing/${r.id}`, lastmod: r.published_at });
    for (const r of brokers.data ?? []) {
      if (r.slug) entries.push({ path: `/agent/${encodeURIComponent(r.slug)}`, lastmod: r.published_at });
    }
    for (const r of agencies.data ?? []) {
      if (r.slug) entries.push({ path: `/agency/${encodeURIComponent(r.slug)}`, lastmod: r.published_at });
    }
  }

  return new Response(buildSitemap(origin, entries), {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
});
