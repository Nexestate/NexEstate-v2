/** Webhook body cap for support-inbound-email (bytes). Oversized payloads are rejected. */
export const SUPPORT_INBOUND_MAX_BODY_BYTES = 1_048_576;

export function utf8ByteLength(value: string): number {
  return new TextEncoder().encode(value).byteLength;
}

export function isInboundBodyTooLarge(rawBody: string, maxBytes = SUPPORT_INBOUND_MAX_BODY_BYTES): boolean {
  return utf8ByteLength(rawBody) > maxBytes;
}

export function isDeclaredContentLengthTooLarge(
  contentLengthHeader: string | null | undefined,
  maxBytes = SUPPORT_INBOUND_MAX_BODY_BYTES,
): boolean {
  if (!contentLengthHeader) return false;
  const n = Number.parseInt(contentLengthHeader, 10);
  return Number.isFinite(n) && n > maxBytes;
}
