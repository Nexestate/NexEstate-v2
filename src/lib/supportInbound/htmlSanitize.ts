/**
 * Inbound HTML hardening for support threads.
 * Prefer text: dangerous markup is stripped and remaining tags are removed.
 */

const DANGEROUS_BLOCK_RE =
  /<(script|style|iframe|object|embed|link|meta|base|form|svg|math)(\s[^>]*)?>[\s\S]*?<\/\1>/gi;
const DANGEROUS_TAG_RE = /<\/?(?:script|style|iframe|object|embed|link|meta|base|form|svg|math)[^>]*>/gi;
const EVENT_HANDLER_RE = /\s+on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi;
const JS_URL_RE = /\s+(href|src|xlink:href|action|formaction)\s*=\s*("\s*(?:javascript|data|vbscript):[^"]*"|'\s*(?:javascript|data|vbscript):[^']*'|[^\s>]+)/gi;
const ALL_TAGS_RE = /<\/?[^>]+>/g;

export type SanitizedInboundBody = {
  bodyText: string | null;
  bodyHtml: string | null;
  stripped: boolean;
};

function decodeBasicEntities(value: string): string {
  return value
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

export function htmlToPlainText(html: string): string {
  const withoutBlocks = html
    .replace(DANGEROUS_BLOCK_RE, ' ')
    .replace(DANGEROUS_TAG_RE, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(ALL_TAGS_RE, ' ');
  return decodeBasicEntities(withoutBlocks).replace(/[ \t]+\n/g, '\n').replace(/[ \t]{2,}/g, ' ').trim();
}

export function stripDangerousInboundHtml(html: string | null | undefined): {
  safeHtml: string | null;
  stripped: boolean;
} {
  if (!html?.trim()) return { safeHtml: null, stripped: false };

  let out = html;
  let stripped = false;

  const afterBlocks = out.replace(DANGEROUS_BLOCK_RE, () => {
    stripped = true;
    return '';
  });
  out = afterBlocks;

  const afterTags = out.replace(DANGEROUS_TAG_RE, () => {
    stripped = true;
    return '';
  });
  out = afterTags;

  if (EVENT_HANDLER_RE.test(out)) {
    stripped = true;
    out = out.replace(EVENT_HANDLER_RE, '');
  }
  EVENT_HANDLER_RE.lastIndex = 0;

  if (JS_URL_RE.test(out)) {
    stripped = true;
    out = out.replace(JS_URL_RE, '');
  }
  JS_URL_RE.lastIndex = 0;

  const textOnly = htmlToPlainText(out);
  if (textOnly !== out.trim()) stripped = true;
  return { safeHtml: textOnly || null, stripped };
}

export function sanitizeInboundBody(input: {
  text?: string | null;
  html?: string | null;
}): SanitizedInboundBody {
  const explicitText = input.text?.trim() || null;
  const { safeHtml, stripped: htmlStripped } = stripDangerousInboundHtml(input.html);
  const bodyText = explicitText || safeHtml;
  return {
    bodyText,
    // Prefer text-only storage/display; never keep inbound HTML for Admin render.
    bodyHtml: null,
    stripped: htmlStripped || Boolean(input.html?.trim()),
  };
}
