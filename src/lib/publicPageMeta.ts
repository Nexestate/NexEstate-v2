/** Metadata / Open Graph בסיסי לעמודים ציבוריים (Wave B–F). */

export type PublicPageMetaInput = {
  title: string;
  description?: string | null;
  canonicalPath?: string;
  imageUrl?: string | null;
};

export function setPublicPageMeta(input: PublicPageMetaInput): () => void {
  const prevTitle = document.title;
  const descriptionSel = 'meta[name="description"]';
  const ogTitleSel = 'meta[property="og:title"]';
  const ogDescSel = 'meta[property="og:description"]';
  const ogUrlSel = 'meta[property="og:url"]';
  const ogImageSel = 'meta[property="og:image"]';
  const canonicalSel = 'link[rel="canonical"]';

  const ensureMeta = (selector: string, attr: 'name' | 'property', key: string) => {
    let el = document.head.querySelector(selector) as HTMLMetaElement | null;
    if (!el) {
      el = document.createElement('meta');
      el.setAttribute(attr, key);
      document.head.appendChild(el);
    }
    return el;
  };

  const ensureLink = (rel: string) => {
    let el = document.head.querySelector(`link[rel="${rel}"]`) as HTMLLinkElement | null;
    if (!el) {
      el = document.createElement('link');
      el.rel = rel;
      document.head.appendChild(el);
    }
    return el;
  };

  document.title = input.title;

  const desc = input.description?.trim() || '';
  if (desc) {
    ensureMeta(descriptionSel, 'name', 'description').content = desc;
    ensureMeta(ogDescSel, 'property', 'og:description').content = desc;
  }
  ensureMeta(ogTitleSel, 'property', 'og:title').content = input.title;

  const canonical =
    input.canonicalPath != null
      ? `${window.location.origin}${input.canonicalPath.startsWith('/') ? input.canonicalPath : `/${input.canonicalPath}`}`
      : window.location.href;
  ensureMeta(ogUrlSel, 'property', 'og:url').content = canonical;
  ensureLink('canonical').href = canonical;

  if (input.imageUrl) {
    ensureMeta(ogImageSel, 'property', 'og:image').content = input.imageUrl;
  }

  return () => {
    document.title = prevTitle;
  };
}