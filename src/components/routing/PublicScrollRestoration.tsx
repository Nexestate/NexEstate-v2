import { useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

const STORAGE_PREFIX = 'nexestate:scroll:';

function scrollKey(pathname: string, search: string) {
  return `${STORAGE_PREFIX}${pathname}${search}`;
}

function pathScrollKey(pathname: string) {
  return `${STORAGE_PREFIX}path:${pathname}`;
}

/**
 * Forward navigation: scroll to top on pathname change.
 * Query-only changes on same path: preserve scroll.
 * POP (back/forward): restore saved position for that path+search.
 * Hash-only navigation: native scroll-into-view (scroll-padding on .public-site).
 */
export function PublicScrollRestoration() {
  const { pathname, hash, search } = useLocation();
  const navType = useNavigationType();
  const keyRef = useRef({ pathname, hash, search });

  useLayoutEffect(() => {
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
  }, []);

  const key = scrollKey(pathname, search);

  useLayoutEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      sessionStorage.setItem(key, String(y));
      sessionStorage.setItem(pathScrollKey(pathname), String(y));
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      onScroll();
    };
  }, [key, pathname]);

  useLayoutEffect(() => {
    const prev = keyRef.current;
    const pathChanged = prev.pathname !== pathname;
    const searchChanged = prev.search !== search;
    const hashChanged = prev.hash !== hash;
    keyRef.current = { pathname, hash, search };

    if (hash && hashChanged) return;

    if (navType === 'POP') {
      const saved = sessionStorage.getItem(key);
      const y = saved != null ? Number(saved) : 0;
      requestAnimationFrame(() => window.scrollTo(0, Number.isFinite(y) ? y : 0));
      return;
    }

    if (!pathChanged && searchChanged) {
      const saved = sessionStorage.getItem(pathScrollKey(pathname));
      const y = saved != null ? Number(saved) : window.scrollY;
      requestAnimationFrame(() => {
        requestAnimationFrame(() => window.scrollTo(0, Number.isFinite(y) ? y : 0));
      });
      return;
    }

    if (pathChanged) {
      window.scrollTo(0, 0);
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    }
  }, [pathname, hash, search, navType, key]);

  return null;
}