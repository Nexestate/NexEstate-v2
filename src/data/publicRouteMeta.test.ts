import { describe, expect, it } from 'vitest';
import {
  LEGAL_DRAFT_PATHS,
  PUBLIC_STATIC_ROUTE_META,
  isSitemapIndexable,
  metaForPublicPath,
  sitemapIndexablePaths,
} from './publicRouteMeta';

describe('publicRouteMeta SEO policy', () => {
  it('keeps a full public inventory of 21 routes', () => {
    expect(PUBLIC_STATIC_ROUTE_META).toHaveLength(21);
  });

  it('excludes legal drafts from sitemap while keeping them in inventory', () => {
    for (const path of LEGAL_DRAFT_PATHS) {
      const route = metaForPublicPath(path);
      expect(route, path).toBeTruthy();
      expect(route!.robots).toContain('noindex');
      expect(isSitemapIndexable(route!)).toBe(false);
    }
    expect(sitemapIndexablePaths()).toHaveLength(16);
    expect(sitemapIndexablePaths()).not.toEqual(expect.arrayContaining([...LEGAL_DRAFT_PATHS]));
  });

  it('marks core marketing routes as sitemap-indexable', () => {
    for (const path of ['/', '/help', '/contact', '/solutions/brokers', '/market', '/reels']) {
      expect(isSitemapIndexable(metaForPublicPath(path)!)).toBe(true);
    }
  });
});
