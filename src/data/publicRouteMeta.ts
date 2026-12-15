import meta from './publicRouteMeta.json';

export type PublicRouteMetaEntry = {
  path: string;
  title: string;
  description: string;
  robots?: string;
};

export const PUBLIC_STATIC_ROUTE_META = meta as PublicRouteMetaEntry[];

export function metaForPublicPath(pathname: string): PublicRouteMetaEntry | undefined {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  return PUBLIC_STATIC_ROUTE_META.find((e) => e.path === normalized);
}