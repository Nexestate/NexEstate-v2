import {
  downloadAiLeaseSessionJson,
  listAiLeaseImportSessions,
} from './aiLeaseStorageUpload';
import type { AiLeaseQueueItem } from './mockProcessingPipeline';
import {
  mergeLocalAndServerDraft,
  parseAiLeaseSessionPayload,
  type SessionDraftMergeResult,
} from './sessionDraftRestore';
import type { AiLeaseSessionPersistPayload } from './sessionPersistPayload';

export async function loadServerSessionDrafts(userId: string): Promise<AiLeaseSessionPersistPayload[]> {
  if (!userId || userId === 'anon') return [];
  const folders = await listAiLeaseImportSessions(userId);
  const drafts: AiLeaseSessionPersistPayload[] = [];
  for (const folder of folders) {
    const raw = await downloadAiLeaseSessionJson(userId, folder);
    const parsed = parseAiLeaseSessionPayload(raw);
    if (parsed) drafts.push(parsed);
  }
  return drafts;
}

export function mergeQueueWithServerDrafts(
  localItems: AiLeaseQueueItem[],
  serverDrafts: AiLeaseSessionPersistPayload[],
): { items: AiLeaseQueueItem[]; conflicts: SessionDraftMergeResult[]; noticesHe: string[] } {
  const byId = new Map(localItems.map((item) => [item.id, item]));
  const conflicts: SessionDraftMergeResult[] = [];
  const noticesHe: string[] = [];

  for (const draft of serverDrafts) {
    const merged = mergeLocalAndServerDraft(byId.get(draft.queueItemId) ?? null, draft);
    if (!merged) continue;
    byId.set(merged.item.id, merged.item);
    if (merged.choice === 'conflict') conflicts.push(merged);
    if (merged.choice === 'server' || merged.choice === 'conflict') noticesHe.push(merged.messageHe);
  }

  for (const local of localItems) {
    if (!serverDrafts.some((draft) => draft.queueItemId === local.id) && !byId.get(local.id)?.sessionRestoreSource) {
      byId.set(local.id, { ...local, sessionRestoreSource: local.sessionRestoreSource ?? 'device' });
    }
  }

  return { items: [...byId.values()], conflicts, noticesHe };
}
