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

export async function fetchMySupportTickets(userId: string): Promise<SupportTicket[]> {
  if (isDemoMode()) return [];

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
  if (isDemoMode()) return [];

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

export interface SupportTicketMessage {
  id: string;
  ticket_id: string;
  author_id: string;
  body: string;
  is_staff: boolean;
  created_at: string;
}

export async function fetchSupportTicketMessages(ticketId: string): Promise<SupportTicketMessage[]> {
  if (isDemoMode()) {
    return [
      {
        id: 'demo-1',
        ticket_id: ticketId,
        author_id: 'demo-user',
        body: 'הודעה ראשונית (הדגמה מקומית).',
        is_staff: false,
        created_at: new Date().toISOString(),
      },
    ];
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
  if (isDemoMode()) return `demo-msg-${Date.now()}`;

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
  if (isDemoMode()) return;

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
