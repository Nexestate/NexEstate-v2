import { isFinanceLedgerEnabled } from '../productCapabilities';

export type FinanceCapabilityRow = {
  id: string;
  labelHe: string;
  enabled: boolean;
  envHint: string;
};

/** Read-only snapshot for Reports / settings — no side effects. */
export function buildFinanceCapabilityRows(): FinanceCapabilityRow[] {
  return [
    {
      id: 'ledger',
      labelHe: 'כרטסת פיננסית (חיובים / תקבולים)',
      enabled: isFinanceLedgerEnabled(),
      envHint: 'VITE_ENABLE_FINANCE_LEDGER',
    },
    {
      id: 'lease_payments',
      labelHe: 'תשלומי שכירות היסטוריים (lease_payments)',
      enabled: true,
      envHint: 'מודול קיים — תמיד זמין בדשבורד נכס',
    },
    {
      id: 'payment_edges',
      labelHe: 'Edge תשלום / חשבוניות',
      enabled: false,
      envHint: 'פריסה ו-Secrets — מחוץ לענף scaffold',
    },
  ];
}

export function financeCapabilitiesHeadline(rows: FinanceCapabilityRow[]): string {
  const on = rows.filter((r) => r.enabled).length;
  return `${on} מתוך ${rows.length} יכולות פעילות בסביבה הנוכחית`;
}