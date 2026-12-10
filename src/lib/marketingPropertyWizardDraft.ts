import type { MarketingPropertyWizardSubmit } from '../components/property/MarketingPropertyCreateWizard';

const PREFIX = 'nexestate:marketing-wizard-draft:v2:';
const ACTIVE_SCOPE_KEY = 'nexestate:marketing-wizard-active-scope';

export type PersistedMarketingWizardDraft = {
  brokerId: string;
  /** new | listing UUID | property UUID */
  scopeKey: string;
  propertyId: string;
  listingId: string;
  step: number;
  savedAt: string;
  payload: Pick<
    MarketingPropertyWizardSubmit,
    'form' | 'marketingAttributes' | 'region' | 'neighborhood' | 'urlFallback'
  >;
};

function storageKey(brokerId: string, scopeKey: string) {
  return `${PREFIX}${brokerId}:${scopeKey}`;
}

function newScopeId() {
  return `new-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

/** ייחוד scope ליצירת מודעה חדשה — לא משתמש בטיוטה ישנה. */
export function beginFreshMarketingWizardScope(brokerId: string): string {
  const scope = newScopeId();
  try {
    sessionStorage.setItem(ACTIVE_SCOPE_KEY, JSON.stringify({ brokerId, scopeKey: scope }));
  } catch {
    /* private mode */
  }
  return scope;
}

export function readActiveMarketingWizardScope(brokerId: string): string | null {
  try {
    const raw = sessionStorage.getItem(ACTIVE_SCOPE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { brokerId?: string; scopeKey?: string };
    if (parsed.brokerId !== brokerId || !parsed.scopeKey) return null;
    return parsed.scopeKey;
  } catch {
    return null;
  }
}

export function setActiveMarketingWizardScope(brokerId: string, scopeKey: string): void {
  try {
    sessionStorage.setItem(ACTIVE_SCOPE_KEY, JSON.stringify({ brokerId, scopeKey }));
  } catch {
    /* */
  }
}

export function clearActiveMarketingWizardScope(): void {
  sessionStorage.removeItem(ACTIVE_SCOPE_KEY);
}

export function saveMarketingWizardDraft(
  brokerId: string,
  scopeKey: string,
  draft: PersistedMarketingWizardDraft,
): void {
  if (draft.brokerId !== brokerId) return;
  try {
    localStorage.setItem(storageKey(brokerId, scopeKey), JSON.stringify(draft));
  } catch {
    /* quota */
  }
}

export function loadMarketingWizardDraft(
  brokerId: string,
  scopeKey: string,
): PersistedMarketingWizardDraft | null {
  try {
    const raw = localStorage.getItem(storageKey(brokerId, scopeKey));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedMarketingWizardDraft;
    if (parsed.brokerId !== brokerId || parsed.scopeKey !== scopeKey) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearMarketingWizardDraft(brokerId: string, scopeKey: string): void {
  localStorage.removeItem(storageKey(brokerId, scopeKey));
}

/** אחרי שמירה מוצלת או ביטול מפורש */
export function clearMarketingWizardDraftForScope(brokerId: string, scopeKey: string): void {
  clearMarketingWizardDraft(brokerId, scopeKey);
  const active = readActiveMarketingWizardScope(brokerId);
  if (active === scopeKey) clearActiveMarketingWizardScope();
}