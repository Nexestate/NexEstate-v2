import { useEffect, useState } from 'react';
import { parsePropertyImageRef } from '../lib/propertyImageRefs';
import { resolvePropertyImageRef } from '../lib/services/storageService';

export function useResolvedPropertyImage(ref: string | undefined): string {
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!ref) {
      setUrl('');
      return;
    }
    let cancelled = false;
    void resolvePropertyImageRef(ref).then((resolved) => {
      if (!cancelled) setUrl(resolved);
    });
    return () => {
      cancelled = true;
    };
  }, [ref]);
  return url;
}

export function useResolvedPropertyImages(refs: string[] | undefined): string[] {
  const [urls, setUrls] = useState<string[]>([]);
  useEffect(() => {
    const list = refs ?? [];
    if (!list.length) {
      setUrls([]);
      return;
    }
    let cancelled = false;
    void Promise.all(list.map((r) => resolvePropertyImageRef(r))).then((resolved) => {
      if (!cancelled) setUrls(resolved);
    });
    return () => {
      cancelled = true;
    };
  }, [refs]);
  return urls;
}

export function firstResolved(refs: string[] | undefined, resolved: string[]): string {
  if (!refs?.length) return '';
  const first = refs[0];
  if (!first) return '';
  const parsed = parsePropertyImageRef(first);
  if (parsed.kind === 'external' && !parsed.url) return '';
  const idx = refs.indexOf(first);
  return resolved[idx] ?? (parsed.kind === 'legacy-public' || parsed.kind === 'external' ? parsed.url : '');
}