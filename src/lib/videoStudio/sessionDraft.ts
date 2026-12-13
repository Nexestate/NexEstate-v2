import type { VideoAspect, VideoTemplateId } from './types';
import type { PersistedSlideRef } from './slideSource';

export const SESSION_DRAFT_KEY = 'nexestate-video-studio-draft-v2';

export type SessionDraftV2 = {
  version: 2;
  ownerUserId: string;
  aspect: VideoAspect;
  template: VideoTemplateId;
  title: string;
  description: string;
  priceLabel: string;
  locationLabel: string;
  factsLine: string;
  contactLine: string;
  logoUrl: string | null;
  listingId: string | null;
  transitionMs: number;
  slideRefs: PersistedSlideRef[];
};

export function readSessionDraft(): SessionDraftV2 | null {
  if (typeof sessionStorage === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(SESSION_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SessionDraftV2;
    if (parsed.version !== 2 || !parsed.ownerUserId || !Array.isArray(parsed.slideRefs)) return null;
    return parsed;
  } catch {
    sessionStorage.removeItem(SESSION_DRAFT_KEY);
    return null;
  }
}

export function writeSessionDraft(draft: SessionDraftV2): void {
  if (typeof sessionStorage === 'undefined') return;
  sessionStorage.setItem(SESSION_DRAFT_KEY, JSON.stringify(draft));
}

export function clearSessionDraft(): void {
  sessionStorage.removeItem(SESSION_DRAFT_KEY);
  sessionStorage.removeItem('nexestate-video-studio-draft-v1');
}