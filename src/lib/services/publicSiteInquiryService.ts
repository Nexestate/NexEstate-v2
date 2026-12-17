import { invokeEdgeFunction } from './edgeFunctions';
import { isDemoMode, requireSupabase, ServiceError, throwIfError } from './serviceHelpers';

export type PublicInquiryType =
  | 'general'
  | 'broker'
  | 'agency'
  | 'property_management'
  | 'demo'
  | 'partnership';

export type PublicSiteInquiry = {
  id: string;
  inquiry_type: PublicInquiryType;
  full_name: string;
  email: string;
  phone: string | null;
  subject: string;
  message: string | null;
  source_path: string;
  status: 'new' | 'reviewed' | 'closed';
  created_at: string;
  visitor_email_status?: string | null;
  admin_email_status?: string | null;
};

/** Isolated demo fixtures for local Sprint B QA — never written to production. */
const DEMO_PUBLIC_INQUIRIES: PublicSiteInquiry[] = [
  {
    id: 'demo-inquiry-1',
    inquiry_type: 'general',
    full_name: 'נועה ברק',
    email: 'noa.visitor.with.a.very.long.email.address@example-public-domain.co.il',
    phone: '052-555-0199',
    subject: 'שאלה על נכס בכרמיאל',
    message:
      'שלום,\n\nראיתי באתר נכס בבניין שקטל ואשמח לקבל פרטים נוספים על יחידות פנויות, מחירים ותנאי שכירות.\n\nתודה מראש,\nנועה',
    source_path: '/contact?type=general',
    status: 'new',
    created_at: '2026-12-17T07:20:00.000Z',
    visitor_email_status: 'failed',
    admin_email_status: 'sent_to_provider',
  },
  {
    id: 'demo-inquiry-2',
    inquiry_type: 'broker',
    full_name: 'איתי מזרחי',
    email: 'broker.lead@example.com',
    phone: null,
    subject: 'הצטרפות כמתווך',
    message: 'אני מתווך מורשה ומעוניין לבדוק שיתוף פעולה עם NexEstate.',
    source_path: '/contact?type=broker',
    status: 'reviewed',
    created_at: '2026-12-14T16:05:00.000Z',
    visitor_email_status: 'sent_to_provider',
    admin_email_status: 'sent_to_provider',
  },
  {
    id: 'demo-inquiry-3',
    inquiry_type: 'demo',
    full_name: 'שירה גולן',
    email: 'shira.demo.request@nexestate.example',
    phone: '03-555-0100',
    subject: 'בקשת הדגמה למשרד',
    message: 'נשמח לתיאום הדגמה לצוות של 8 אנשים בשבוע הבא.',
    source_path: '/contact?type=demo',
    status: 'closed',
    created_at: '2026-12-01T09:30:00.000Z',
    visitor_email_status: 'sent_to_provider',
    admin_email_status: 'skipped_no_recipient',
  },
];

export type PublicInquirySubmitResult = {
  id: string;
  /** Provider acceptance for visitor confirmation email, when notify ran. */
  visitorEmailStatus?: string | null;
  adminEmailStatus?: string | null;
  notifyAttempted: boolean;
};

export async function submitPublicSiteInquiry(input: {
  inquiryType: PublicInquiryType;
  fullName: string;
  email: string;
  phone?: string;
  subject: string;
  message?: string;
  sourcePath: string;
  websiteTrap?: string;
}): Promise<PublicInquirySubmitResult> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('submit_public_site_inquiry', {
    p_inquiry_type: input.inquiryType,
    p_full_name: input.fullName,
    p_email: input.email,
    p_phone: input.phone ?? null,
    p_subject: input.subject,
    p_message: input.message ?? null,
    p_source_path: input.sourcePath,
    p_website_trap: input.websiteTrap ?? '',
  });
  if (error) {
    const code = error.message ?? '';
    // Honeypot: pretend success so bots do not learn the trap field.
    if (code.includes('spam_detected')) {
      return { id: 'blocked', notifyAttempted: false };
    }
    if (code.includes('rate_limited')) throw new ServiceError('יותר מדי פניות בזמן קצר. נסו שוב מאוחר יותר.');
    if (code.includes('invalid_')) throw new ServiceError('נא לבדוק את השדות ולנסות שוב.');
    throwIfError(error);
  }
  const id = String(data);

  // Persistence already succeeded — notify is best-effort and must not undo the inquiry.
  try {
    const notify = await invokeEdgeFunction<{
      visitorEmailStatus?: string;
      adminEmailStatus?: string;
      duplicate?: boolean;
    }>('notify-public-inquiry', { inquiryId: id });
    return {
      id,
      notifyAttempted: true,
      visitorEmailStatus: notify.visitorEmailStatus ?? null,
      adminEmailStatus: notify.adminEmailStatus ?? null,
    };
  } catch {
    return { id, notifyAttempted: true, visitorEmailStatus: 'failed', adminEmailStatus: null };
  }
}

export async function fetchAdminPublicSiteInquiries(): Promise<PublicSiteInquiry[]> {
  if (isDemoMode()) return DEMO_PUBLIC_INQUIRIES.map((r) => ({ ...r }));

  const client = requireSupabase();
  const { data, error } = await client.rpc('admin_list_public_site_inquiries', { p_limit: 200 });
  throwIfError(error);
  return (data ?? []) as PublicSiteInquiry[];
}

export async function updateAdminPublicSiteInquiryStatus(
  id: string,
  status: PublicSiteInquiry['status'],
): Promise<void> {
  if (isDemoMode()) {
    const row = DEMO_PUBLIC_INQUIRIES.find((r) => r.id === id);
    if (!row) throw new ServiceError('הפנייה לא נמצאה.', 'NOT_FOUND');
    row.status = status;
    return;
  }

  const client = requireSupabase();
  const { error } = await client.rpc('admin_update_public_site_inquiry_status', {
    p_id: id,
    p_status: status,
  });
  if (error) {
    const code = error.message ?? '';
    if (code.includes('not_allowed')) throw new ServiceError('אין הרשאת אדמין לעדכון סטטוס.', 'FORBIDDEN');
    if (code.includes('invalid_status')) throw new ServiceError('סטטוס לא תקין.', 'VALIDATION');
    if (code.includes('not_found')) throw new ServiceError('הפנייה לא נמצאה.', 'NOT_FOUND');
    throwIfError(error);
  }
}

export type PublicInquiryRetryResult = {
  visitorEmailStatus?: string | null;
  adminEmailStatus?: string | null;
  outcome?: string | null;
  code?: string | null;
  channels?: {
    visitor?: { status?: string | null; attemptedSend?: boolean; recovered?: boolean; claimed?: boolean };
    admin?: { status?: string | null; attemptedSend?: boolean; recovered?: boolean; claimed?: boolean };
  };
};

/** Admin-only secure retry of failed/skipped inquiry emails (server enforces role + atomic claim). */
export async function retryPublicInquiryEmailNotify(inquiryId: string): Promise<PublicInquiryRetryResult> {
  if (isDemoMode()) {
    const row = DEMO_PUBLIC_INQUIRIES.find((r) => r.id === inquiryId);
    if (!row) throw new ServiceError('הפנייה לא נמצאה.', 'NOT_FOUND');
    // Demo only: simulate recovery of failed visitor channel without calling Edge.
    if (row.visitor_email_status === 'failed') {
      row.visitor_email_status = 'sent_to_provider';
      return {
        visitorEmailStatus: 'sent_to_provider',
        adminEmailStatus: row.admin_email_status ?? null,
        outcome: 'partial_sent',
        channels: {
          visitor: { status: 'sent_to_provider', attemptedSend: true, recovered: false, claimed: true },
          admin: { status: row.admin_email_status, attemptedSend: false, recovered: false, claimed: false },
        },
      };
    }
    return {
      visitorEmailStatus: row.visitor_email_status ?? null,
      adminEmailStatus: row.admin_email_status ?? null,
      outcome: 'no_eligible_channels',
      channels: {
        visitor: { status: row.visitor_email_status, attemptedSend: false },
        admin: { status: row.admin_email_status, attemptedSend: false },
      },
    };
  }

  const notify = await invokeEdgeFunction<{
    visitorEmailStatus?: string;
    adminEmailStatus?: string;
    outcome?: string;
    code?: string;
    channels?: PublicInquiryRetryResult['channels'];
    success?: boolean;
    error?: string;
  }>('notify-public-inquiry', { inquiryId, retry: true });
  return {
    visitorEmailStatus: notify.visitorEmailStatus ?? null,
    adminEmailStatus: notify.adminEmailStatus ?? null,
    outcome: notify.outcome ?? null,
    code: notify.code ?? null,
    channels: notify.channels,
  };
}