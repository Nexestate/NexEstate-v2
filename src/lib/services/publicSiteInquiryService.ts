import { requireSupabase, ServiceError, throwIfError } from './serviceHelpers';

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
}): Promise<string> {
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
    if (code.includes('spam_detected')) return 'blocked';
    if (code.includes('rate_limited')) throw new ServiceError('יותר מדי פניות בזמן קצר. נסו שוב מאוחר יותר.');
    if (code.includes('invalid_')) throw new ServiceError('נא לבדוק את השדות ולנסות שוב.');
    throwIfError(error);
  }
  return String(data);
}

export async function fetchAdminPublicSiteInquiries(): Promise<PublicSiteInquiry[]> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('admin_list_public_site_inquiries', { p_limit: 200 });
  throwIfError(error);
  return (data ?? []) as PublicSiteInquiry[];
}

export async function updateAdminPublicSiteInquiryStatus(
  id: string,
  status: PublicSiteInquiry['status'],
): Promise<void> {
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