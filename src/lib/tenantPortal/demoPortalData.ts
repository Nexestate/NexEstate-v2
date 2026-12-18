/** Synthetic tenant portal snapshot — read-only MVP, not loaded from production DB. */

export type TenantPortalDemoLease = {
  propertyTitle: string;
  unitLabel: string;
  monthlyRent: number;
  endsAt: string;
  status: 'active' | 'ending_soon' | 'ended';
};

export type TenantPortalDemoMessage = {
  id: string;
  subject: string;
  body: string;
  sentAt: string;
  channel: 'in_app';
};

export type TenantPortalDemoDocument = {
  label: string;
  status: 'uploaded' | 'missing';
};

export const TENANT_PORTAL_DEMO_PROFILE = {
  tenantName: 'דנה כהן (דמו)',
  managerLabel: 'ניהול נכס — NexEstate דמו',
};

export const TENANT_PORTAL_DEMO_LEASE: TenantPortalDemoLease = {
  propertyTitle: 'רוטשילד 12, תל אביב',
  unitLabel: 'דירה 4',
  monthlyRent: 7200,
  endsAt: '2026-08-31',
  status: 'active',
};

export const TENANT_PORTAL_DEMO_MESSAGES: TenantPortalDemoMessage[] = [
  {
    id: 'demo-msg-1',
    subject: 'תזכורת תשלום',
    body: 'שלום דנה,\nתזכורת ידידותית לתשלום שכירות לחודש הנוכחי.',
    sentAt: '2026-12-01T09:00:00+02:00',
    channel: 'in_app',
  },
  {
    id: 'demo-msg-2',
    subject: 'תחזוקה בנכס',
    body: 'ביום 20.12 יבוצע בדיקת מזגן ביחידה — גישה בין 09:00–12:00.',
    sentAt: '2026-12-10T14:30:00+02:00',
    channel: 'in_app',
  },
];

export const TENANT_PORTAL_DEMO_DOCUMENTS: TenantPortalDemoDocument[] = [
  { label: 'תעודת זהות', status: 'uploaded' },
  { label: 'חוזה חתום', status: 'uploaded' },
  { label: 'ערבות בנקאית', status: 'missing' },
];