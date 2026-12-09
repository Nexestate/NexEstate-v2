export type TenantMessageChannel = 'in_app' | 'email_mock' | 'whatsapp_prepare';

export type TenantMessageKind =
  | 'general'
  | 'maintenance'
  | 'works'
  | 'utilities'
  | 'payment_reminder'
  | 'lease_renewal'
  | 'custom';

export const TENANT_MESSAGE_TEMPLATES: Record<
  TenantMessageKind,
  { label: string; subject: string; body: string }
> = {
  general: {
    label: 'עדכון כללי',
    subject: 'עדכון מהנכס',
    body: 'שלום {{name}},\n\nרצינו לעדכן אותך:\n\n',
  },
  maintenance: {
    label: 'תחזוקה',
    subject: 'תחזוקה בנכס',
    body: 'שלום {{name}},\n\nתוחל תחזוקה בנכס ביום ___ בשעות ___.\n\n',
  },
  works: {
    label: 'עבודות בנכס',
    subject: 'עבודות מתוכננות',
    body: 'שלום {{name}},\n\nייתכנו עבודות בנכס:\n\n',
  },
  utilities: {
    label: 'הפסקת מים/חשמל',
    subject: 'הפסקה מתוכננת',
    body: 'שלום {{name}},\n\nשימו לב להפסקה מתוכננת:\n\n',
  },
  payment_reminder: {
    label: 'תזכורת תשלום',
    subject: 'תזכורת תשלום',
    body: 'שלום {{name}},\n\nתזכורת לתשלום שכירות לחודש ___\n\n',
  },
  lease_renewal: {
    label: 'תזכורת חידוש חוזה',
    subject: 'חידוש חוזה',
    body: 'שלום {{name}},\n\nהחוזה מסתיים ב-___ — נשמח לתאם חידוש.\n\n',
  },
  custom: {
    label: 'הודעה מותאמת',
    subject: 'הודעה מהמנהל',
    body: '',
  },
};

export type TenantMessageRecipient = {
  tenantId: string;
  tenantName: string;
  email?: string;
  phone?: string;
};

export type TenantMessageDraft = {
  idempotencyKey: string;
  propertyId?: string;
  kind: TenantMessageKind;
  channel: TenantMessageChannel;
  subject: string;
  body: string;
  recipientIds: string[];
};

export type TenantMessageLogEntry = TenantMessageDraft & {
  id: string;
  sentAt: string;
  status: 'queued' | 'sent_mock' | 'partial_mock';
};

const STORAGE_KEY = 'nexestate-tenant-message-log';

export function buildIdempotencyKey(draft: Pick<TenantMessageDraft, 'recipientIds' | 'subject' | 'body'>): string {
  return `${draft.recipientIds.sort().join(',')}|${draft.subject}|${draft.body}`.slice(0, 240);
}

export function dedupeRecipients(recipients: TenantMessageRecipient[]): TenantMessageRecipient[] {
  const seen = new Set<string>();
  return recipients.filter((r) => {
    if (seen.has(r.tenantId)) return false;
    seen.add(r.tenantId);
    return true;
  });
}

export function renderTemplateBody(body: string, name: string): string {
  return body.replace(/\{\{name\}\}/g, name);
}

export function readMessageLog(): TenantMessageLogEntry[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as TenantMessageLogEntry[];
  } catch {
    return [];
  }
}

export function appendMessageLog(entry: TenantMessageLogEntry): void {
  if (typeof localStorage === 'undefined') return;
  const prev = readMessageLog();
  localStorage.setItem(STORAGE_KEY, JSON.stringify([entry, ...prev].slice(0, 100)));
}

export function wasRecentlySent(key: string, withinMs = 60_000): boolean {
  const t = Date.now();
  return readMessageLog().some((e) => e.idempotencyKey === key && t - new Date(e.sentAt).getTime() < withinMs);
}

export function sendTenantMessagesMock(draft: TenantMessageDraft): TenantMessageLogEntry {
  if (wasRecentlySent(draft.idempotencyKey)) {
    throw new Error('duplicate_send');
  }
  const entry: TenantMessageLogEntry = {
    ...draft,
    id: `msg-${Date.now()}`,
    sentAt: new Date().toISOString(),
    status: 'sent_mock',
  };
  appendMessageLog(entry);
  return entry;
}