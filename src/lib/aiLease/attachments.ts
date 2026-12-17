import type { AiLeaseAttachmentStub, AiLeaseDocumentVersionMeta } from './types';

export function createAttachmentStub(input: {
  queueItemId: string;
  fileName: string;
  versionMeta: AiLeaseDocumentVersionMeta;
  leaseId: string | null;
}): AiLeaseAttachmentStub {
  return {
    id: `attach-stub-${input.queueItemId}`,
    file_name: input.fileName,
    document_role: input.versionMeta.document_role,
    revision: input.versionMeta.revision,
    linked_lease_id: input.leaseId,
    persist_enabled: false,
  };
}