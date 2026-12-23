import { isDemoMode } from '../services/serviceHelpers';
import { supabase } from '../supabase';
import type { AiLeaseQueueItem } from './mockProcessingPipeline';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
let jobsTableAvailable: boolean | null = null;

/**
 * Best-effort server cache for import drafts.
 * The jobs table is held until backup + approval; missing table must not block local recovery.
 * Extraction payloads stay on the authenticated user's own rows. Do not log document text.
 */
export async function persistAiLeaseImportJobs(userId: string, items: AiLeaseQueueItem[]): Promise<void> {
  if (!userId || isDemoMode() || !supabase || items.length === 0 || jobsTableAvailable === false) return;
  const rows = items
    .filter((item) => item.status !== 'duplicate_blocked' && UUID_RE.test(item.id))
    .map((item) => ({
      id: item.id,
      user_id: userId,
      status:
        item.status === 'ready'
          ? 'extracted'
          : item.status === 'error'
            ? 'rejected'
            : 'uploaded',
      source_filename: item.uploadFileName,
      storage_path: item.storagePath ?? null,
      extraction: {
        extraction: item.extraction ?? {},
        match: item.match ?? {},
        matchOverrides: item.matchOverrides ?? {},
        importOperationKind: item.importOperationKind ?? null,
        reconcileDecisions: item.reconcileDecisions ?? {},
        fieldReview: item.fieldReview ?? {},
        wizardStep: item.wizardStep ?? 1,
        contentHash: item.contentHash ?? null,
        storageStatus: item.storageStatus ?? null,
      },
      match: item.match ?? {},
      updated_at: new Date().toISOString(),
    }));
  if (rows.length === 0) return;
  const { error } = await supabase.from('ai_lease_import_jobs').upsert(rows, { onConflict: 'id' });
  jobsTableAvailable = !error;
}
