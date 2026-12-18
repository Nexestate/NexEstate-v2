import { describe, expect, it } from 'vitest';
import { parseInboundAttachments } from './attachments';

describe('parseInboundAttachments', () => {
  it('keeps metadata only and never copies content', () => {
    const result = parseInboundAttachments([
      { id: 'att_1', filename: 'lease.pdf', content_type: 'application/pdf', size: 1200, content: 'AAAA' },
    ]);
    expect(result.attachments[0]?.storageBlocked).toBe(true);
    expect(result.attachments[0]?.blockReason).toBe('c2_metadata_only');
    expect(JSON.stringify(result)).not.toMatch(/AAAA/);
  });

  it('rejects oversized and dangerous attachments', () => {
    const result = parseInboundAttachments([
      { filename: 'huge.pdf', content_type: 'application/pdf', size: 11 * 1024 * 1024 },
      { filename: 'payload.exe', content_type: 'application/octet-stream', size: 10 },
    ]);
    expect(result.rejectedCount).toBe(2);
    expect(result.attachments.map((a) => a.blockReason)).toEqual(['oversize', 'dangerous_type']);
  });
});
