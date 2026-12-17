import { isDemoMode, requireSupabase, ServiceError, throwIfError } from './serviceHelpers';

export type SupportTicketStatus = 'open' | 'in_progress' | 'resolved';
export type SupportTicketPriority = 'low' | 'medium' | 'high';

export interface SupportTicket {
  id: string;
  user_id: string;
  subject: string;
  message: string;
  status: SupportTicketStatus;
  priority: SupportTicketPriority;
  admin_notes: string | null;
  created_at: string;
  updated_at: string;
  user_name?: string;
  user_email?: string;
}

export interface SupportTicketMessage {
  id: string;
  ticket_id: string;
  author_id: string;
  body: string;
  is_staff: boolean;
  created_at: string;
}

export async function createSupportTicket(
  userId: string,
  payload: { subject: string; message: string; priority?: SupportTicketPriority },
): Promise<SupportTicket> {
  if (!payload.subject.trim() || !payload.message.trim()) {
    throw new ServiceError('נא למלא נושא והודעה');
  }

  if (isDemoMode()) {
    return {
      id: `ticket-${Date.now()}`,
      user_id: userId,
      subject: payload.subject,
      message: payload.message,
      status: 'open',
      priority: payload.priority ?? 'medium',
      admin_notes: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
  }

  const client = requireSupabase();
  const { data, error } = await client
    .from('support_tickets')
    .insert({
      user_id: userId,
      subject: payload.subject.trim(),
      message: payload.message.trim(),
      priority: payload.priority ?? 'medium',
    })
    .select('*')
    .single();

  throwIfError(error);
  return data as unknown as SupportTicket;
}

/** Isolated demo fixtures for local Sprint B QA — never written to production. */
const DEMO_ADMIN_TICKETS: SupportTicket[] = [
  {
    id: 'demo-ticket-1',
    user_id: 'demo-broker-1',
    subject: 'בעיה בהעלאת מסמכים לחוזה',
    message:
      'שלום, ניסיתי להעלות קובץ PDF של חוזה שכירות והמערכת מציגה שגיאה אחרי כמה שניות. המייל שלי הוא broker.support.demo@nexestate.example עם כתובת ארוכה לבדיקת שבירה בממשק.',
    status: 'open',
    priority: 'high',
    admin_notes: null,
    created_at: '2026-12-16T09:15:00.000Z',
    updated_at: '2026-12-16T09:15:00.000Z',
    user_name: 'דנה כהן',
    user_email: 'broker.support.demo@nexestate.example',
  },
  {
    id: 'demo-ticket-2',
    user_id: 'demo-buyer-1',
    subject: 'שאלה על שיתוף נכס',
    message: 'קיבלתי קישור לשיתוף נכס אבל איני רואה את הפרטים המלאים. האם צריך אימות מייל?',
    status: 'in_progress',
    priority: 'medium',
    admin_notes: 'נבדק — ממתין לאימות מייל מהמשתמש.',
    created_at: '2026-12-15T14:40:00.000Z',
    updated_at: '2026-12-17T08:00:00.000Z',
    user_name: 'יוסי לוי',
    user_email: 'buyer.very.long.email.address.for.layout@example-domain.co.il',
  },
  {
    id: 'demo-ticket-3',
    user_id: 'demo-owner-1',
    subject: 'בקשה להבהרה על חשבונית',
    message: 'הנושא טופל בטלפון. תודה.',
    status: 'resolved',
    priority: 'low',
    admin_notes: 'נסגר לאחר שיחה.',
    created_at: '2026-12-10T11:00:00.000Z',
    updated_at: '2026-12-12T16:20:00.000Z',
    user_name: 'מיכל אברהם',
    user_email: 'owner.demo@nexestate.example',
  },
];

const DEMO_TICKET_MESSAGES: Record<string, SupportTicketMessage[]> = {
  'demo-ticket-2': [
    {
      id: 'demo-msg-1',
      ticket_id: 'demo-ticket-2',
      author_id: 'demo-staff',
      body: 'שלום יוסי, בדקנו — נדרש אימות כתובת המייל. שלחנו קישור מחדש.',
      is_staff: true,
      created_at: '2026-12-16T10:00:00.000Z',
    },
    {
      id: 'demo-msg-2',
      ticket_id: 'demo-ticket-2',
      author_id: 'demo-buyer-1',
      body: 'תודה, אבדוק ואעדכן.',
      is_staff: false,
      created_at: '2026-12-16T12:30:00.000Z',
    },
  ],
};

export async function fetchMySupportTickets(userId: string): Promise<SupportTicket[]> {
  if (isDemoMode()) return DEMO_ADMIN_TICKETS.filter((t) => t.user_id === userId);

  const client = requireSupabase();
  const { data, error } = await client
    .from('support_tickets')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  throwIfError(error);
  return (data ?? []) as SupportTicket[];
}

export async function fetchAdminSupportTickets(search?: string): Promise<SupportTicket[]> {
  if (isDemoMode()) {
    const q = search?.trim().toLowerCase();
    if (!q) return DEMO_ADMIN_TICKETS.map((t) => ({ ...t }));
    return DEMO_ADMIN_TICKETS.filter(
      (t) =>
        t.subject.toLowerCase().includes(q) ||
        t.message.toLowerCase().includes(q) ||
        (t.user_email ?? '').toLowerCase().includes(q) ||
        (t.user_name ?? '').toLowerCase().includes(q),
    ).map((t) => ({ ...t }));
  }

  const client = requireSupabase();
  const { data, error } = await client
    .from('support_tickets')
    .select('id, user_id, subject, message, status, priority, admin_notes, created_at, updated_at')
    .order('created_at', { ascending: false })
    .limit(500);

  throwIfError(error);

  const tickets = (data ?? []) as SupportTicket[];
  const userIds = [...new Set(tickets.map((t) => t.user_id).filter(Boolean))];
  const profiles = new Map<string, { full_name?: string; email?: string }>();
  if (userIds.length > 0) {
    const { data: profileRows, error: profileError } = await client
      .from('profiles')
      .select('id, full_name, email')
      .in('id', userIds);
    throwIfError(profileError);
    for (const profile of profileRows ?? []) {
      profiles.set(profile.id as string, {
        full_name: profile.full_name as string | undefined,
        email: profile.email as string | undefined,
      });
    }
  }

  const rows = tickets.map((ticket) => {
    const profile = profiles.get(ticket.user_id);
    return {
      ...ticket,
      user_name: profile?.full_name,
      user_email: profile?.email,
    };
  });

  const q = search?.trim();
  if (!q) return rows;

  return rows.filter(
    (t) =>
      t.subject.includes(q) ||
      t.message.includes(q) ||
      t.user_name?.includes(q) ||
      t.user_email?.toLowerCase().includes(q.toLowerCase()),
  );
}

export async function fetchSupportTicketMessages(ticketId: string): Promise<SupportTicketMessage[]> {
  if (isDemoMode()) {
    return (DEMO_TICKET_MESSAGES[ticketId] ?? []).map((m) => ({ ...m }));
  }

  const client = requireSupabase();
  const { data, error } = await client
    .from('support_ticket_messages')
    .select('id, ticket_id, author_id, body, is_staff, created_at')
    .eq('ticket_id', ticketId)
    .order('created_at', { ascending: true });

  throwIfError(error);
  return (data ?? []) as SupportTicketMessage[];
}

export async function appendSupportTicketMessage(
  ticketId: string,
  body: string,
  asStaff = false,
): Promise<string> {
  if (!body.trim()) throw new ServiceError('נא לכתוב הודעה');
  if (isDemoMode()) {
    const id = `demo-msg-${Date.now()}`;
    const list = DEMO_TICKET_MESSAGES[ticketId] ?? (DEMO_TICKET_MESSAGES[ticketId] = []);
    list.push({
      id,
      ticket_id: ticketId,
      author_id: asStaff ? 'demo-staff' : 'demo-user',
      body: body.trim(),
      is_staff: asStaff,
      created_at: new Date().toISOString(),
    });
    return id;
  }

  const client = requireSupabase();
  const { data, error } = await client.rpc('append_support_ticket_message', {
    p_ticket_id: ticketId,
    p_body: body.trim(),
    p_as_staff: asStaff,
  });

  if (error) {
    const code = error.message ?? '';
    if (code.includes('rate_limited')) {
      throw new ServiceError('נשלחו יותר מדי הודעות. נסו שוב בעוד דקה.', 'RATE_LIMITED');
    }
    if (code.includes('message_too_long')) {
      throw new ServiceError('ההודעה ארוכה מדי. קצרו ושלחו שוב.', 'VALIDATION');
    }
    if (code.includes('forbidden') || code.includes('not_authenticated') || code.includes('ticket_not_found')) {
      throw new ServiceError('אין הרשאה לשלוח הודעה בפנייה זו.', 'FORBIDDEN');
    }
    throwIfError(error);
  }
  return data as string;
}

export async function updateSupportTicketStatus(
  ticketId: string,
  updates: { status?: SupportTicketStatus; admin_notes?: string | null },
): Promise<void> {
  if (isDemoMode()) {
    const ticket = DEMO_ADMIN_TICKETS.find((t) => t.id === ticketId);
    if (!ticket) throw new ServiceError('הפנייה לא נמצאה.', 'NOT_FOUND');
    if (updates.status !== undefined) ticket.status = updates.status;
    if (updates.admin_notes !== undefined) ticket.admin_notes = updates.admin_notes;
    ticket.updated_at = new Date().toISOString();
    return;
  }

  const client = requireSupabase();
  const { error } = await client
    .from('support_tickets')
    .update({
      ...updates,
      updated_at: new Date().toISOString(),
    })
    .eq('id', ticketId);

  throwIfError(error);
}

/** Owner-authorized close (`resolved`) or reopen (`open`) via SECURITY DEFINER RPC. */
export async function setMySupportTicketStatus(
  ticketId: string,
  status: 'open' | 'resolved',
): Promise<void> {
  if (isDemoMode()) return;

  const client = requireSupabase();
  const { error } = await client.rpc('set_my_support_ticket_status', {
    p_ticket_id: ticketId,
    p_status: status,
  });
  if (error) {
    const code = error.message ?? '';
    if (code.includes('forbidden') || code.includes('not_authenticated') || code.includes('ticket_not_found')) {
      throw new ServiceError('אין הרשאה לעדכן את סטטוס הפנייה.', 'FORBIDDEN');
    }
    if (code.includes('invalid_status')) {
      throw new ServiceError('סטטוס לא תקין.', 'VALIDATION');
    }
    throwIfError(error);
  }
}
