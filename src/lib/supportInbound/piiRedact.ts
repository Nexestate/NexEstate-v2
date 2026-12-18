const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PII_KEYS = new Set([
  'subject',
  'from',
  'from_email',
  'fromEmail',
  'email',
  'sender',
  'to',
  'body',
  'bodyText',
  'bodyHtml',
  'body_text',
  'body_html',
  'html',
  'text',
  'attachments',
]);

export function redactEmailLike(value: string): string {
  return value.replace(EMAIL_RE, '[redacted-email]');
}

export function redactInboundPii(value: unknown): unknown {
  if (value == null) return value;
  if (typeof value === 'string') return redactEmailLike(value);
  if (Array.isArray(value)) return value.map((item) => redactInboundPii(item));
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      if (PII_KEYS.has(key)) {
        out[key] = '[redacted]';
        continue;
      }
      out[key] = redactInboundPii(nested);
    }
    return out;
  }
  return value;
}
