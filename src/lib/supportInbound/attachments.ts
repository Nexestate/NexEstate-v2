/**
 * C2 inbound attachments: metadata only — no Storage writes, no content blobs, no execution.
 */

const BLOCKED_MIME_PREFIXES = [
  'application/x-msdownload',
  'application/javascript',
  'text/javascript',
  'application/x-sh',
  'application/x-httpd-php',
];
const ALLOWED_MIME_PREFIXES = ['image/', 'text/plain', 'application/pdf'];
const ALLOWED_MIME_EXACT = new Set([
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);
const BLOCKED_EXTENSIONS = new Set([
  '.exe',
  '.bat',
  '.cmd',
  '.com',
  '.msi',
  '.scr',
  '.ps1',
  '.vbs',
  '.js',
  '.jar',
  '.html',
  '.htm',
  '.svg',
]);

export type InboundAttachmentMeta = {
  filename: string;
  contentType: string | null;
  sizeBytes: number | null;
  providerAttachmentId: string | null;
  storageBlocked: true;
  blockReason: 'c2_metadata_only' | 'dangerous_type' | 'unsupported_type' | 'oversize' | 'too_many';
};

export type AttachmentParseResult = {
  attachments: InboundAttachmentMeta[];
  rejectedCount: number;
};

const DEFAULT_MAX_BYTES = 10 * 1024 * 1024;
const DEFAULT_MAX_COUNT = 10;

function extensionOf(name: string): string {
  const i = name.lastIndexOf('.');
  return i >= 0 ? name.slice(i).toLowerCase() : '';
}

function isDangerous(filename: string, contentType: string | null): boolean {
  const ext = extensionOf(filename);
  if (BLOCKED_EXTENSIONS.has(ext)) return true;
  const ct = (contentType || '').toLowerCase();
  return BLOCKED_MIME_PREFIXES.some((p) => ct.startsWith(p));
}

function isAllowedType(filename: string, contentType: string | null): boolean {
  const ct = (contentType || '').toLowerCase();
  if (ALLOWED_MIME_EXACT.has(ct)) return true;
  if (ALLOWED_MIME_PREFIXES.some((p) => ct === p || ct.startsWith(p))) return true;
  const ext = extensionOf(filename);
  return ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.pdf', '.txt', '.doc', '.docx', '.xls', '.xlsx'].includes(ext);
}

export type RawInboundAttachment = {
  id?: string | null;
  filename?: string | null;
  content_type?: string | null;
  size?: number | null;
  content?: unknown;
  content_base64?: unknown;
};

export function parseInboundAttachments(
  raw: RawInboundAttachment[] | null | undefined,
  options?: { maxBytes?: number; maxCount?: number },
): AttachmentParseResult {
  const maxBytes = options?.maxBytes ?? DEFAULT_MAX_BYTES;
  const maxCount = options?.maxCount ?? DEFAULT_MAX_COUNT;
  const attachments: InboundAttachmentMeta[] = [];
  let rejectedCount = 0;
  const items = raw ?? [];

  items.forEach((item, index) => {
    const filename = (item.filename || 'attachment').trim() || 'attachment';
    const contentType = item.content_type ?? null;
    const sizeBytes = typeof item.size === 'number' ? item.size : null;

    const meta = (
      blockReason: InboundAttachmentMeta['blockReason'],
    ): InboundAttachmentMeta => ({
      filename,
      contentType,
      sizeBytes,
      providerAttachmentId: item.id ?? null,
      storageBlocked: true,
      blockReason,
    });

    if (index >= maxCount) {
      rejectedCount += 1;
      attachments.push(meta('too_many'));
      return;
    }

    if (sizeBytes !== null && sizeBytes > maxBytes) {
      rejectedCount += 1;
      attachments.push(meta('oversize'));
      return;
    }

    if (isDangerous(filename, contentType)) {
      rejectedCount += 1;
      attachments.push(meta('dangerous_type'));
      return;
    }

    if (!isAllowedType(filename, contentType) && (contentType || extensionOf(filename))) {
      rejectedCount += 1;
      attachments.push(meta('unsupported_type'));
      return;
    }

    attachments.push(meta('c2_metadata_only'));
  });

  return { attachments, rejectedCount };
}
