import { clearSessionDraft } from './sessionDraft';

/** Call on logout — does not delete IndexedDB blobs (user may log back in); draft refs are cleared. */
export function clearVideoStudioSessionOnLogout(): void {
  clearSessionDraft();
}