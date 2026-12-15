/** Metadata / Open Graph / JSON-LD לעמודים ציבוריים (Wave B–F). */

export type PublicPageMetaInput = {
  title: string;
  description?: string | null;
  /** `null` = no canonical/og:url at all (e.g. URLs that carry a secret token). */
  canonicalPath?: string | null;
  imageUrl?: string | null;
  /** e.g. 'noindex, nofollow' for token pages. */
  robots?: string;
  /** schema.org object(s), rendered as application/ld+json. */
  jsonLd?: Record<string, unknown> | Record<string, unknown>[] | null;
};

const JSON_LD_ID = 'public-page-jsonld';

export function publicCanonicalUrl(path: string, origin: string = window.location.origin): string {
  return `${origin}${path.startsWith('/') ? path : `/${path}`}`;
}

/**
 * Sets page metadata and returns a cleanup that restores every tag it touched, so SPA
 * navigation never leaves a stale canonical/og:url pointing at the previous page.
 */
export function setPublicPageMeta(input: PublicPageMetaInput): () => void {
  const restores: (() => void)[] = [];
  const prevTitle = document.title;
  restores.push(() => {
    document.title = prevTitle;
  });

  const setTag = (tag: 'meta' | 'link', keyAttr: string, key: string, valueAttr: string, value: string) => {
    let el = document.head.querySelector(`${tag}[${keyAttr}="${key}"]`) as HTMLElement | null;
    if (el) {
      const prev = el.getAttribute(valueAttr);
      const node = el;
      restores.push(() => {
        if (prev == null) node.removeAttribute(valueAttr);
        else node.setAttribute(valueAttr, prev);
      });
    } else {
      el = document.createElement(tag);
      el.setAttribute(keyAttr, key);
      document.head.appendChild(el);
      const node = el;
      restores.push(() => node.remove());
    }
    el.setAttribute(valueAttr, value);
  };

  document.title = input.title;
  const canonical =
    input.canonicalPath === null
      ? null
      : input.canonicalPath != null
        ? publicCanonicalUrl(input.canonicalPath)
        : window.location.href.split('#')[0]!;

  const removeHead = (selector: string) => {
    const el = document.head.querySelector(selector);
    if (!el) return;
    const parent = el.parentNode;
    const node = el;
    restores.push(() => {
      if (parent) parent.appendChild(node);
    });
    node.remove();
  };

  const desc = input.description?.trim();
  if (desc) {
    setTag('meta', 'name', 'description', 'content', desc);
    setTag('meta', 'property', 'og:description', 'content', desc);
  }
  setTag('meta', 'property', 'og:title', 'content', input.title);
  if (input.canonicalPath === null) {
    removeHead('link[rel="canonical"]');
    removeHead('meta[property="og:url"]');
  } else if (canonical) {
    setTag('meta', 'property', 'og:url', 'content', canonical);
    setTag('link', 'rel', 'canonical', 'href', canonical);
  }
  if (input.imageUrl) {
    setTag('meta', 'property', 'og:image', 'content', input.imageUrl);
    setTag('meta', 'name', 'twitter:card', 'content', 'summary_large_image');
  }
  if (input.robots) setTag('meta', 'name', 'robots', 'content', input.robots);

  if (input.jsonLd) {
    document.getElementById(JSON_LD_ID)?.remove();
    const script = document.createElement('script');
    script.type = 'application/ld+json';
    script.id = JSON_LD_ID;
    script.textContent = JSON.stringify(input.jsonLd).replace(/</g, '\\u003c');
    document.head.appendChild(script);
    restores.push(() => script.remove());
  }

  return () => {
    for (const restore of restores.reverse()) restore();
  };
}
