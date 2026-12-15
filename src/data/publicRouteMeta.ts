import meta from './publicRouteMeta.json';

export type PublicRouteMetaEntry = {
  path: string;
  title: string;
  description: string;
  h1?: string;
  lead?: string;
  links?: { href: string; label: string }[];
  /** When set, injected into initial HTML. Legal drafts use noindex until approved. */
  robots?: string;
  /**
   * When false, path is in the public HTML inventory but must not appear in sitemap.xml.
   * Default: true (indexable).
   */
  sitemap?: boolean;
};

export const LEGAL_DRAFT_PATHS = [
  '/terms',
  '/privacy',
  '/cookies',
  '/listing-terms',
  '/accessibility',
] as const;

export const PUBLIC_STATIC_ROUTE_META = meta as PublicRouteMetaEntry[];

export function metaForPublicPath(pathname: string): PublicRouteMetaEntry | undefined {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  return PUBLIC_STATIC_ROUTE_META.find((e) => e.path === normalized);
}

export function isSitemapIndexable(route: PublicRouteMetaEntry): boolean {
  if (route.sitemap === false) return false;
  if (route.robots?.includes('noindex')) return false;
  return true;
}

export function sitemapIndexablePaths(): string[] {
  return PUBLIC_STATIC_ROUTE_META.filter(isSitemapIndexable).map((r) => r.path);
}
