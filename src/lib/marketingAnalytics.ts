import { isDemoMode, requireSupabase } from './services/serviceHelpers';
import { isMarketingVideoProductEnabled } from './productCapabilities';

export type MarketingListingEventType =
  | 'listing_view'
  | 'video_start'
  | 'video_complete'
  | 'listing_click'
  | 'favorite'
  | 'share'
  | 'contact'
  | 'whatsapp'
  | 'lead_submit';

const SESSION_STORAGE_KEY = 'nexestate_mkt_session';

function sessionKey(): string {
  if (typeof sessionStorage === 'undefined') return `ephemeral-${Date.now()}`;
  let key = sessionStorage.getItem(SESSION_STORAGE_KEY);
  if (!key) {
    key =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `s-${Math.random().toString(36).slice(2)}`;
    sessionStorage.setItem(SESSION_STORAGE_KEY, key);
  }
  return key.slice(0, 64);
}

/** רושם אירוע ציבורי למודעה מפורסמת בלבד — ללא מדדים מדומים. */
export async function recordMarketingListingEvent(
  listingId: string,
  eventType: MarketingListingEventType,
  metadata?: Record<string, unknown>,
): Promise<void> {
  if (isDemoMode() || !isMarketingVideoProductEnabled()) return;
  try {
    const client = requireSupabase();
    await client.rpc('record_marketing_listing_event', {
      p_listing_id: listingId,
      p_event_type: eventType,
      p_session_key: sessionKey(),
      p_metadata: metadata ?? {},
    });
  } catch {
    /* analytics must not break UX */
  }
}