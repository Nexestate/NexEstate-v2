/**
 * C2 scaffold: attachment metadata only — no Storage writes, no DB blobs.
 */

const BLOCKED_MIME_PREFIXES = ['application/x-msdownload', 'application/javascript', 'text/javascript'];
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
]);

export type InboundAttachmentMeta = {
  filename: string;
  contentType: string | null;
  sizeBytes: number | null;
  providerAttachmentId: string | null;
  storageBlocked: true;
  blockReason: 'c2_scaffold_no_storage' | 'dangerous_type' | 'oversize';
};

export type AttachmentParseResult = {
  attachments: InboundAttachmentMeta[];
  rejectedCount: number;
};

const DEFAULT_MAX_BYTES = 10 * 1024 * 1024;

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

export type RawInboundAttachment = {
  id?: string | null;
  filename?: string | null;
  content_type?: string | null;
  size?: number | null;
};

export function parseInboundAttachments(
  raw: RawInboundAttachment[] | null | undefined,
  options?: { maxBytes?: number },
): AttachmentParseResult {
  const maxBytes = options?.maxBytes ?? DEFAULT_MAX_BYTES;
  const attachments: InboundAttachmentMeta[] = [];
  let rejectedCount = 0;

  for (const item of raw ?? []) {
    const filename = (item.filename || 'attachment').trim() || 'attachment';
    const contentType = item.content_type ?? null;
    const sizeBytes = typeof item.size === 'number' ? item.size : null;

    if (sizeBytes !== null && sizeBytes > maxBytes) {
      rejectedCount += 1;
      attachments.push({
        filename,
        contentType,
        sizeBytes,
        providerAttachmentId: item.id ?? null,
        storageBlocked: true,
        blockReason: 'oversize',
      });
      continue;
    }

    if (isDangerous(filename, contentType)) {
      rejectedCount += 1;
      attachments.push({
        filename,
        contentType,
        sizeBytes,
        providerAttachmentId: item.id ?? null,
        storageBlocked: true,
        blockReason: 'dangerous_type',
      });
      continue;
    }

    attachments.push({
      filename,
      contentType,
      sizeBytes,
      providerAttachmentId: item.id ?? null,
      storageBlocked: true,
      blockReason: 'c2_scaffold_no_storage',
    });
  }

  return { attachments, rejectedCount };
}