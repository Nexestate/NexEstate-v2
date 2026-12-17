/**
 * Inbound HTML hardening for support threads — no DOM parser; deterministic string passes.
 */

const STRIP_TAG_RE = /<\/?(?:script|style|iframe|object|embed|link|meta|base|form)[^>]*>/gi;
const EVENT_HANDLER_RE = /\s+on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi;
const JS_URL_RE = /\s+(href|src|xlink:href)\s*=\s*("\s*javascript:[^"]*"|'\s*javascript:[^']*')/gi;

export type SanitizedInboundBody = {
  bodyText: string | null;
  bodyHtml: string | null;
  stripped: boolean;
};

export function stripDangerousInboundHtml(html: string | null | undefined): {
  safeHtml: string | null;
  stripped: boolean;
} {
  if (!html?.trim()) return { safeHtml: null, stripped: false };
  let out = html;
  let stripped = false;

  const afterTags = out.replace(STRIP_TAG_RE, () => {
    stripped = true;
    return '';
  });
  out = afterTags;

  if (EVENT_HANDLER_RE.test(out)) {
    stripped = true;
    out = out.replace(EVENT_HANDLER_RE, '');
  }
  if (JS_URL_RE.test(out)) {
    stripped = true;
    out = out.replace(JS_URL_RE, '');
  }

  const trimmed = out.trim();
  return { safeHtml: trimmed || null, stripped };
}

export function sanitizeInboundBody(input: {
  text?: string | null;
  html?: string | null;
}): SanitizedInboundBody {
  const bodyText = input.text?.trim() || null;
  const { safeHtml, stripped } = stripDangerousInboundHtml(input.html);
  return {
    bodyText,
    bodyHtml: safeHtml,
    stripped,
  };
}