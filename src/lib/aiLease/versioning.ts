import type { AiLeaseDocumentVersionMeta } from './types';

export function createPrimaryVersionMeta(label: string): AiLeaseDocumentVersionMeta {
  return {
    document_role: 'primary',
    revision: 1,
    parent_queue_item_id: null,
    label,
  };
}

export function createAddendumVersionMeta(
  parentQueueItemId: string,
  revision: number,
  label: string,
): AiLeaseDocumentVersionMeta {
  return {
    document_role: 'addendum',
    revision,
    parent_queue_item_id: parentQueueItemId,
    label,
  };
}

export function versionRoleLabelHe(role: AiLeaseDocumentVersionMeta['document_role']): string {
  switch (role) {
    case 'primary':
      return 'חוזה ראשי';
    case 'addendum':
      return 'נספח';
    case 'amendment':
      return 'תיקון';
    default:
      return role;
  }
}