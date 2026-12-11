import type { IntegrationConnectionPublic } from '../services/integrationConnectionService';
import { providerStatus, type ProviderEntry } from './providerRegistry';

export type IntegrationDisplayState =
  | 'connected'
  | 'sandbox'
  | 'not_connected'
  | 'action_required'
  | 'error'
  | 'coming_soon';

export const INTEGRATION_STATE_LABELS: Record<IntegrationDisplayState, string> = {
  connected: 'מחובר',
  sandbox: 'מחובר · Sandbox',
  not_connected: 'לא מחובר',
  action_required: 'נדרשת פעולה',
  error: 'שגיאת חיבור',
  coming_soon: 'בקרוב',
};

export const INTEGRATION_STATE_TONE: Record<
  IntegrationDisplayState,
  'success' | 'primary' | 'outline' | 'warning' | 'destructive' | 'default'
> = {
  connected: 'success',
  sandbox: 'primary',
  not_connected: 'outline',
  action_required: 'warning',
  error: 'destructive',
  coming_soon: 'default',
};

/** A connection not re-verified within this window is shown as needing action. */
export const INTEGRATION_RETEST_DAYS = 90;

/**
 * Display state only reflects what the server recorded after a real test against the provider.
 * Saved-but-untested or stale connections are never shown as connected.
 */
export function deriveIntegrationState(
  provider: ProviderEntry,
  connection: IntegrationConnectionPublic | undefined,
  now: Date = new Date(),
): IntegrationDisplayState {
  if (providerStatus(provider) === 'coming_soon') return 'coming_soon';
  if (!connection) return 'not_connected';
  if (connection.status === 'connected') {
    if (!connection.last_tested_at) return 'action_required';
    const ageDays = (now.getTime() - new Date(connection.last_tested_at).getTime()) / 86_400_000;
    if (ageDays > INTEGRATION_RETEST_DAYS) return 'action_required';
    return connection.credentials_environment === 'production' ? 'connected' : 'sandbox';
  }
  if (connection.status === 'error' || connection.last_error) return 'error';
  return 'not_connected';
}

export type ProviderPresentation = {
  logo?: string;
  description: string;
  credentialFields?: { key: string; label: string; secret?: boolean }[];
};

export const PROVIDER_PRESENTATION: Record<string, ProviderPresentation> = {
  morning: {
    logo: '/integrations/morning.png',
    description: 'הפקת חשבוניות וקבלות מתוך התקבולים שנרשמים ב-NexEstate.',
  },
  icount: {
    logo: '/integrations/icount.svg',
    description: 'הפקת מסמכים חשבונאיים וסנכרון להנהלת החשבונות.',
    credentialFields: [
      { key: 'company_id', label: 'מזהה חברה (cid)' },
      { key: 'api_key', label: 'מפתח API', secret: true },
    ],
  },
  sumit: {
    logo: '/integrations/sumit.png',
    description: 'חשבוניות, קבלות וסליקה בממשק אחד.',
    credentialFields: [{ key: 'api_key', label: 'מפתח API', secret: true }],
  },
  grow: {
    logo: '/integrations/grow.svg',
    description: 'קישורי תשלום וגבייה מקוונת משוכרים ולקוחות.',
    credentialFields: [
      { key: 'user_id', label: 'מזהה משתמש (userId)' },
      { key: 'api_key', label: 'מפתח API', secret: true },
    ],
  },
  cardcom: {
    logo: '/integrations/cardcom.svg',
    description: 'סליקת כרטיסי אשראי ודפי תשלום מאובטחים.',
    credentialFields: [
      { key: 'terminal_number', label: 'מספר מסוף' },
      { key: 'api_name', label: 'שם API' },
      { key: 'api_password', label: 'סיסמת API', secret: true },
    ],
  },
  payplus: {
    logo: '/integrations/payplus.png',
    description: 'סליקת אשראי, דפי תשלום וחיובים חוזרים.',
    credentialFields: [
      { key: 'api_key', label: 'API Key', secret: true },
      { key: 'secret_key', label: 'Secret Key', secret: true },
    ],
  },
  tranzila: {
    logo: '/integrations/tranzila.webp',
    description: 'סליקת כרטיסי אשראי ותשלומים מקוונים.',
    credentialFields: [
      { key: 'supplier', label: 'מספר ספק (supplier)' },
      { key: 'tranzila_token', label: 'TranzilaTK', secret: true },
    ],
  },
  sms: { description: 'שליחת הודעות SMS לשוכרים וללקוחות.' },
  webhooks: { description: 'חיבור אירועים מ-NexEstate לכלי אוטומציה חיצוניים.' },
};
