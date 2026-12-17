import { invokeEdgeFunction } from './edgeFunctions';
import { isDemoMode, requireSupabase, ServiceError, throwIfError } from './serviceHelpers';

export type SupportReplyLocale = 'he' | 'en';
export type SupportReplySource = 'public' | 'registered';

export type SupportReplyDeliveryStatus =
  | 'queued'
  | 'sending'
  | 'sent_to_provider'
  | 'failed'
  | 'skipped_no_provider'
  | 'skipped_no_recipient'
  | 'delivery_uncertain';

export type SupportReplyTemplate = {
  id: string;
  slug: string;
  locale: SupportReplyLocale;
  name: string;
  subject_template: string;
  body_template: string;
  is_active: boolean;
};

export type SupportOutboundReply = {
  id: string;
  action_id: string;
  source: SupportReplySource;
  inquiry_id: string | null;
  ticket_id: string | null;
  author_id: string;
  recipient_email: string;
  recipient_name: string | null;
  subject: string;
  body_text: string;
  body_html: string | null;
  body_hash: string;
  locale: SupportReplyLocale;
  template_id: string | null;
  delivery_status: SupportReplyDeliveryStatus;
  provider_message_id: string | null;
  idempotency_key: string | null;
  delivery_uncertain: boolean;
  error_code: string | null;
  thread_message_id: string | null;
  created_at: string;
  updated_at: string;
};

export type SupportReplySendResult = {
  success?: boolean;
  outcome?: string | null;
  deliveryStatus?: string | null;
  providerMessageId?: string | null;
  deliveryUncertain?: boolean;
  attemptedSend?: boolean;
  error?: string;
  warning?: string;
  demo?: boolean;
};

const DEMO_TEMPLATES: SupportReplyTemplate[] = [
  {
    id: 'demo-tpl-he',
    slug: 'general_ack',
    locale: 'he',
    name: 'מענה כללי',
    subject_template: 'תשובה לפנייתך — {{subject}}',
    body_template: 'שלום {{name}},\n\nתודה שפנית ל-NexEstate.\n\n{{body}}\n\nבברכה,\nצוות NexEstate',
    is_active: true,
  },
  {
    id: 'demo-tpl-en',
    slug: 'general_ack',
    locale: 'en',
    name: 'General reply',
    subject_template: 'Reply to your inquiry — {{subject}}',
    body_template:
      'Hello {{name}},\n\nThank you for contacting NexEstate.\n\n{{body}}\n\nBest regards,\nThe NexEstate Team',
    is_active: true,
  },
];

const DEMO_REPLIES: SupportOutboundReply[] = [];

export function applyReplyTemplate(
  template: SupportReplyTemplate,
  vars: { name: string; subject: string; body: string },
): { subject: string; body: string } {
  const replace = (s: string) =>
    s
      .split('{{name}}').join(vars.name)
      .split('{{subject}}').join(vars.subject)
      .split('{{body}}').join(vars.body)
      .split('{{brand}}').join('NexEstate');
  return { subject: replace(template.subject_template), body: replace(template.body_template) };
}

export function supportReplyDeliveryLabel(status: string | null | undefined): string {
  switch (status) {
    case 'queued':
      return 'ממתין לשליחה';
    case 'sending':
      return 'מתבצעת שליחה';
    case 'sent_to_provider':
      return 'הועבר לספק המייל';
    case 'failed':
      return 'השליחה נכשלה';
    case 'skipped_no_provider':
      return 'דולג — ספק מייל לא זמין';
    case 'skipped_no_recipient':
      return 'דולג — אין נמען';
    case 'delivery_uncertain':
      return 'לא ניתן לאמת את תוצאת השליחה';
    default:
      return 'סטטוס לא ידוע';
  }
}

export function shouldShowSupportReplyRetry(
  status: SupportReplyDeliveryStatus | string | null | undefined,
  uncertain?: boolean,
): boolean {
  if (uncertain || status === 'delivery_uncertain') return false;
  return (
    status === 'queued' ||
    status === 'failed' ||
    status === 'skipped_no_provider' ||
    status === 'skipped_no_recipient'
  );
}

export function supportReplyOutcomeMessage(
  outcome: string | null | undefined,
): { tone: 'success' | 'warning' | 'error' | 'info'; text: string } {
  switch (outcome) {
    case 'sent_to_provider':
      return { tone: 'success', text: 'התשובה הועברה לשליחה בהצלחה.' };
    case 'already_complete':
      return { tone: 'info', text: 'לא נדרשת שליחה חוזרת — המייל כבר הועבר לשליחה.' };
    case 'delivery_uncertain':
      return {
        tone: 'warning',
        text:
          'לא ניתן לאמת את מצב השליחה הקודמת. שליחה חוזרת חסומה כדי למנוע כפילות — נדרשת בדיקה ידנית.',
      };
    case 'in_progress':
      return { tone: 'info', text: 'מתבצעת כעת שליחה עבור תשובה זו.' };
    case 'all_failed':
    case 'failed':
      return { tone: 'error', text: 'לא הצלחנו לשלוח את המייל. ניתן לנסות שוב.' };
    case 'not_eligible':
      return { tone: 'info', text: 'לא נדרשת שליחה כעת.' };
    default:
      return { tone: 'info', text: 'הפעולה הושלמה.' };
  }
}

export async function fetchSupportReplyTemplates(): Promise<SupportReplyTemplate[]> {
  if (isDemoMode()) return DEMO_TEMPLATES.map((t) => ({ ...t }));
  const client = requireSupabase();
  const { data, error } = await client.rpc('admin_list_support_reply_templates');
  throwIfError(error);
  return (data ?? []) as SupportReplyTemplate[];
}

export async function fetchSupportOutboundReplies(input: {
  source: SupportReplySource;
  inquiryId?: string;
  ticketId?: string;
}): Promise<SupportOutboundReply[]> {
  if (isDemoMode()) {
    return DEMO_REPLIES.filter((r) => {
      if (input.source === 'public') return r.source === 'public' && r.inquiry_id === input.inquiryId;
      return r.source === 'registered' && r.ticket_id === input.ticketId;
    }).map((r) => ({ ...r }));
  }
  const client = requireSupabase();
  const { data, error } = await client.rpc('admin_list_support_outbound_replies', {
    p_source: input.source,
    p_inquiry_id: input.inquiryId ?? null,
    p_ticket_id: input.ticketId ?? null,
  });
  if (error) {
    const code = error.message ?? '';
    if (code.includes('not_allowed')) throw new ServiceError('אין הרשאת אדמין.', 'FORBIDDEN');
    throwIfError(error);
  }
  return (data ?? []) as SupportOutboundReply[];
}

export async function createSupportOutboundReply(input: {
  source: SupportReplySource;
  inquiryId?: string;
  ticketId?: string;
  subject: string;
  bodyText: string;
  locale: SupportReplyLocale;
  templateId?: string | null;
  actionId?: string;
  threadMessageId?: string | null;
}): Promise<SupportOutboundReply> {
  if (isDemoMode()) {
    const row: SupportOutboundReply = {
      id: `demo-reply-${Date.now()}`,
      action_id: input.actionId ?? `demo-action-${Date.now()}`,
      source: input.source,
      inquiry_id: input.source === 'public' ? (input.inquiryId ?? null) : null,
      ticket_id: input.source === 'registered' ? (input.ticketId ?? null) : null,
      author_id: 'demo-admin',
      recipient_email: 'demo.recipient@example.com',
      recipient_name: 'Demo Recipient',
      subject: input.subject,
      body_text: input.bodyText,
      body_html: null,
      body_hash: 'demo-hash',
      locale: input.locale,
      template_id: input.templateId ?? null,
      delivery_status: 'queued',
      provider_message_id: null,
      idempotency_key: null,
      delivery_uncertain: false,
      error_code: null,
      thread_message_id: input.threadMessageId ?? null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    DEMO_REPLIES.push(row);
    return { ...row };
  }

  const client = requireSupabase();
  const { data, error } = await client.rpc('admin_create_support_outbound_reply', {
    p_source: input.source,
    p_inquiry_id: input.inquiryId ?? null,
    p_ticket_id: input.ticketId ?? null,
    p_subject: input.subject,
    p_body_text: input.bodyText,
    p_locale: input.locale,
    p_template_id: input.templateId ?? null,
    p_action_id: input.actionId ?? null,
    p_thread_message_id: input.threadMessageId ?? null,
  });
  if (error) {
    const code = error.message ?? '';
    if (code.includes('not_allowed')) throw new ServiceError('אין הרשאת אדמין לשליחת תשובה.', 'FORBIDDEN');
    if (code.includes('subject_body_required')) throw new ServiceError('נא למלא נושא ותוכן.', 'VALIDATION');
    if (code.includes('message_too_long')) throw new ServiceError('ההודעה ארוכה מדי.', 'VALIDATION');
    if (code.includes('html_not_allowed') || code.includes('invalid_subject')) {
      throw new ServiceError('תוכן לא חוקי בנושא או בגוף ההודעה.', 'VALIDATION');
    }
    if (code.includes('rate_limited')) throw new ServiceError('חריגה ממגבלת שליחה. נסו שוב בעוד דקה.', 'RATE_LIMIT');
    if (code.includes('not_found')) throw new ServiceError('הפנייה לא נמצאה.', 'NOT_FOUND');
    throwIfError(error);
  }
  return data as SupportOutboundReply;
}

export async function sendSupportOutboundReply(
  replyId: string,
  opts?: { retry?: boolean },
): Promise<SupportReplySendResult> {
  if (isDemoMode()) {
    const row = DEMO_REPLIES.find((r) => r.id === replyId);
    if (!row) throw new ServiceError('התשובה לא נמצאה.', 'NOT_FOUND');
    if (row.delivery_uncertain) {
      return { success: true, outcome: 'delivery_uncertain', deliveryStatus: 'delivery_uncertain', attemptedSend: false };
    }
    if (row.delivery_status === 'sent_to_provider') {
      return { success: true, outcome: 'already_complete', deliveryStatus: 'sent_to_provider', attemptedSend: false };
    }
    row.delivery_status = 'sent_to_provider';
    row.provider_message_id = `demo-provider-${Date.now()}`;
    row.updated_at = new Date().toISOString();
    return {
      success: true,
      outcome: 'sent_to_provider',
      deliveryStatus: 'sent_to_provider',
      providerMessageId: row.provider_message_id,
      attemptedSend: true,
      demo: true,
    };
  }

  return invokeEdgeFunction<SupportReplySendResult>('admin-reply-inquiry', {
    replyId,
    retry: opts?.retry === true,
  });
}
