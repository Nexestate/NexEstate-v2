/**
 * Capability registry for optional external providers.
 * Source: docs/INTEGRATIONS_PROVIDER_MATRIX.md (official-docs review). A capability marked 'documented'
 * only means it appears in the provider's official docs — not that NexEstate supports it.
 */

export type ProviderCategory = 'accounting' | 'payments' | 'messaging' | 'automation';

/** Implementation stage. 'active' requires adapter + sandbox evidence (see providerStatus). */
export type ProviderStage = 'coming_soon' | 'mock_local' | 'sandbox_tested' | 'active';

export type CapabilityDocStatus = 'documented' | 'not_verified';

export type ProviderCapability = { key: string; label: string; doc: CapabilityDocStatus };

export type ProviderEntry = {
  slug: string;
  name: string;
  category: ProviderCategory;
  priority?: number;
  docsUrl?: string;
  stage: ProviderStage;
  /** ISO date + test reference; required before stage can be shown as sandbox_tested / active. */
  evidence?: { verifiedAt: string; testRef: string };
  capabilities: ProviderCapability[];
  notes?: string;
};

export const PROVIDER_CATEGORY_LABELS: Record<ProviderCategory, string> = {
  accounting: 'חשבוניות והנהלת חשבונות',
  payments: 'סליקה ותשלומים',
  messaging: 'תקשורת',
  automation: 'אוטומציות',
};

export const PROVIDER_STAGE_LABELS: Record<ProviderStage, string> = {
  coming_soon: 'בקרוב',
  mock_local: 'בפיתוח (סביבת בדיקות בלבד)',
  sandbox_tested: 'נבדק ב-Sandbox',
  active: 'זמין',
};

export const PROVIDERS: ProviderEntry[] = [
  {
    slug: 'morning',
    name: 'Morning (חשבונית ירוקה)',
    category: 'accounting',
    priority: 1,
    docsUrl: 'https://developers.morning.co/api',
    stage: 'mock_local',
    capabilities: [
      { key: 'oauth_client_credentials', label: 'הזדהות OAuth 2.0', doc: 'documented' },
      { key: 'documents_api', label: 'הפקת מסמכים (REST)', doc: 'documented' },
      { key: 'sandbox', label: 'סביבת Sandbox נפרדת', doc: 'documented' },
      { key: 'webhooks', label: 'Webhooks', doc: 'not_verified' },
    ],
    notes: 'מפתח API דורש מנוי מתאים אצל Morning.',
  },
  {
    slug: 'icount',
    name: 'iCount',
    category: 'accounting',
    docsUrl: 'https://apiv3.icount.co.il/',
    stage: 'mock_local',
    capabilities: [
      { key: 'api_v3', label: 'API v3', doc: 'documented' },
      { key: 'sandbox', label: 'סביבת Sandbox', doc: 'not_verified' },
    ],
  },
  {
    slug: 'sumit',
    name: 'SUMIT',
    category: 'accounting',
    stage: 'mock_local',
    capabilities: [{ key: 'documents_api', label: 'חשבוניות וסליקה משולבות', doc: 'not_verified' }],
  },
  {
    slug: 'grow',
    name: 'GROW (Meshulam)',
    category: 'payments',
    docsUrl: 'https://developers.grow.business/reference',
    stage: 'mock_local',
    capabilities: [
      { key: 'payment_process', label: 'תשלום חד-פעמי', doc: 'documented' },
      { key: 'sandbox', label: 'סביבת Sandbox', doc: 'documented' },
      { key: 'webhooks', label: 'עדכון שרת ואישור עסקה', doc: 'documented' },
      { key: 'recurring', label: 'חיוב חוזר / הוראת קבע', doc: 'not_verified' },
    ],
    notes: 'ל-Bit / Apple Pay / Google Pay אין Sandbox ייעודי לפי התיעוד. חיבור אמיתי דורש בדיקה מוצלחת — ללא סליקה ב-QA.',
  },
  {
    slug: 'cardcom',
    name: 'Cardcom',
    category: 'payments',
    docsUrl: 'https://developer.cardcom.solutions/',
    stage: 'mock_local',
    capabilities: [{ key: 'payments', label: 'סליקת אשראי', doc: 'documented' }],
  },
  {
    slug: 'payplus',
    name: 'PayPlus',
    category: 'payments',
    docsUrl: 'https://docs.payplus.co.il/',
    stage: 'mock_local',
    capabilities: [{ key: 'payments', label: 'סליקת אשראי', doc: 'documented' }],
  },
  {
    slug: 'tranzila',
    name: 'Tranzila',
    category: 'payments',
    docsUrl: 'https://docs.tranzila.com/',
    stage: 'mock_local',
    capabilities: [{ key: 'payments', label: 'סליקת אשראי', doc: 'not_verified' }],
  },
  {
    slug: 'sms',
    name: 'SMS',
    category: 'messaging',
    stage: 'coming_soon',
    capabilities: [],
  },
  {
    slug: 'webhooks',
    name: 'Webhooks / Make / Zapier',
    category: 'automation',
    stage: 'coming_soon',
    capabilities: [],
  },
];

/** Never reports more than the evidence supports. */
export function providerStatus(p: ProviderEntry): ProviderStage {
  if ((p.stage === 'active' || p.stage === 'sandbox_tested') && !p.evidence) return 'coming_soon';
  return p.stage;
}

export function isProviderConnectable(p: ProviderEntry): boolean {
  return providerStatus(p) === 'active';
}

export function providersByCategory(list: ProviderEntry[] = PROVIDERS): [ProviderCategory, ProviderEntry[]][] {
  const order: ProviderCategory[] = ['accounting', 'payments', 'messaging', 'automation'];
  return order
    .map((c) => [c, list.filter((p) => p.category === c).sort((a, b) => (a.priority ?? 99) - (b.priority ?? 99))] as [ProviderCategory, ProviderEntry[]])
    .filter(([, items]) => items.length > 0);
}
