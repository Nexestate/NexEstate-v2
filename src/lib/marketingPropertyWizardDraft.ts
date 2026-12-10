import type { MarketingPropertyWizardSubmit } from '../components/property/MarketingPropertyCreateWizard';

const PREFIX = 'nexestate:marketing-wizard-draft:';

export type PersistedMarketingWizardDraft = {
  brokerId: string;
  propertyId: string;
  listingId: string;
  step: number;
  savedAt: string;
  payload: Pick<
    MarketingPropertyWizardSubmit,
    'form' | 'marketingAttributes' | 'region' | 'neighborhood' | 'urlFallback'
  >;
};

function key(brokerId: string) {
  return `${PREFIX}${brokerId}`;
}

export function saveMarketingWizardDraft(brokerId: string, draft: PersistedMarketingWizardDraft): void {
  try {
    localStorage.setItem(key(brokerId), JSON.stringify(draft));
  } catch {
    /* quota */
  }
}

export function loadMarketingWizardDraft(brokerId: string): PersistedMarketingWizardDraft | null {
  try {
    const raw = localStorage.getItem(key(brokerId));
    if (!raw) return null;
    return JSON.parse(raw) as PersistedMarketingWizardDraft;
  } catch {
    return null;
  }
}

export function clearMarketingWizardDraft(brokerId: string): void {
  localStorage.removeItem(key(brokerId));
}