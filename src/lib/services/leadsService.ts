import { DEMO_CLIENTS, DEMO_LEADS } from '../../data/demoData';
import type { Client, ClientType, Lead, LeadStatus, PropertyKind } from '../../types/domain';
import { loadNotificationPrefs } from '../notificationPrefs';
import { showBrowserNotification } from '../pushNotifications';
import { createNotification } from './notificationsService';
import { isDemoMode, requireSupabase, ServiceError, throwIfError } from './serviceHelpers';

export async function fetchLeads(brokerId?: string): Promise<Lead[]> {
  if (isDemoMode()) return DEMO_LEADS;

  const client = requireSupabase();
  let query = client
    .from('leads')
    .select('*, properties(title)')
    .order('created_at', { ascending: false });

  if (brokerId) query = query.eq('broker_id', brokerId);

  const { data, error } = await query;
  throwIfError(error);

  return (data ?? []).map((row) => ({
    id: row.id,
    broker_id: row.broker_id,
    property_id: row.property_id ?? undefined,
    property_title: (row.properties as { title?: string } | null)?.title,
    full_name: row.full_name,
    phone: row.phone,
    email: (row.email as string | null) ?? undefined,
    status: row.status as LeadStatus,
    source: row.source ?? undefined,
    interest: (row.interest as string | null) ?? undefined,
    notes: (row.notes as string | null) ?? undefined,
    converted_client_id: (row.converted_client_id as string | null) ?? undefined,
    created_at: row.created_at,
  }));
}

export async function fetchClients(brokerId?: string): Promise<Client[]> {
  if (isDemoMode()) return DEMO_CLIENTS;

  const client = requireSupabase();
  let query = client.from('clients').select('*').order('created_at', { ascending: false });
  if (brokerId) query = query.eq('broker_id', brokerId);

  const { data, error } = await query;
  throwIfError(error);

  return (data ?? []).map((row) => mapClientRow(row));
}

function mapClientRow(row: Record<string, unknown>): Client {
  return {
    id: row.id as string,
    broker_id: (row.broker_id as string | null) ?? undefined,
    full_name: row.full_name as string,
    type: row.type as Client['type'],
    email: (row.email as string | null) ?? undefined,
    phone: (row.phone as string | null) ?? undefined,
    budget_min: (row.budget_min as number | null) ?? undefined,
    budget_max: (row.budget_max as number | null) ?? undefined,
    preferred_cities: (row.preferred_cities as string[] | null) ?? undefined,
    preferred_kinds: (row.preferred_kinds as PropertyKind[] | null) ?? undefined,
    min_rooms: (row.min_rooms as number | null) ?? undefined,
    min_area: (row.min_area as number | null) ?? undefined,
    linked_property_id: (row.linked_property_id as string | null) ?? undefined,
    notes: (row.notes as string | null) ?? undefined,
    source: (row.source as string | null) ?? undefined,
    created_at: row.created_at as string,
  };
}

export type ClientPayload = {
  full_name: string;
  type: ClientType;
  phone?: string;
  email?: string;
  budget_min?: number;
  budget_max?: number;
  preferred_cities?: string[];
  preferred_kinds?: PropertyKind[];
  min_rooms?: number;
  min_area?: number;
  linked_property_id?: string;
  notes?: string;
  source?: string;
};

export async function createLead(
  brokerId: string,
  payload: { full_name: string; phone: string; source?: string; property_title?: string },
): Promise<string> {
  if (isDemoMode()) {
    const id = `lead-${Date.now()}`;
    DEMO_LEADS.unshift({
      id,
      broker_id: brokerId,
      full_name: payload.full_name,
      phone: payload.phone,
      source: payload.source,
      property_title: payload.property_title,
      status: 'new',
      created_at: new Date().toISOString(),
    });
    await notifyLeadCreated(brokerId, payload.full_name, payload.property_title);
    return id;
  }

  const client = requireSupabase();
  const { data, error } = await client
    .from('leads')
    .insert({
      broker_id: brokerId,
      full_name: payload.full_name,
      phone: payload.phone,
      source: payload.source,
      status: 'new',
    })
    .select('id')
    .single();
  throwIfError(error);
  if (!data) throw new ServiceError('Lead insert returned no data');

  await notifyLeadCreated(brokerId, payload.full_name, payload.property_title);
  return data.id as string;
}

async function notifyLeadCreated(
  brokerId: string,
  leadName: string,
  propertyTitle?: string,
): Promise<void> {
  const prefs = loadNotificationPrefs();
  if (!prefs.leadAlerts) return;

  const message = propertyTitle
    ? `${leadName} השאיר/ה פרטים לגבי ${propertyTitle}`
    : `${leadName} השאיר/ה פרטים — ליד חדש`;

  const notification = await createNotification({
    userId: brokerId,
    type: 'lead',
    title: 'ליד חדש',
    message,
    severity: 'info',
    link: '/broker/leads',
  });

  if (notification && prefs.pushEnabled) {
    showBrowserNotification({
      title: notification.title,
      body: notification.message,
      tag: notification.id,
      url: '/broker/leads',
      type: 'lead',
    });
  }
}

export async function createClient(brokerId: string, payload: ClientPayload): Promise<string> {
  if (isDemoMode()) {
    const id = `client-${Date.now()}`;
    DEMO_CLIENTS.unshift({
      id,
      broker_id: brokerId,
      full_name: payload.full_name,
      type: payload.type,
      phone: payload.phone,
      email: payload.email,
      budget_min: payload.budget_min,
      budget_max: payload.budget_max,
      preferred_cities: payload.preferred_cities,
      preferred_kinds: payload.preferred_kinds,
      min_rooms: payload.min_rooms,
      min_area: payload.min_area,
      linked_property_id: payload.linked_property_id,
      notes: payload.notes,
      source: payload.source,
      created_at: new Date().toISOString(),
    });
    return id;
  }

  const client = requireSupabase();
  const { data, error } = await client
    .from('clients')
    .insert({
      broker_id: brokerId,
      full_name: payload.full_name,
      type: payload.type,
      phone: payload.phone,
      email: payload.email,
      budget_min: payload.budget_min ?? null,
      budget_max: payload.budget_max ?? null,
      preferred_cities: payload.preferred_cities ?? [],
      preferred_kinds: payload.preferred_kinds ?? [],
      min_rooms: payload.min_rooms ?? null,
      min_area: payload.min_area ?? null,
      linked_property_id: payload.linked_property_id ?? null,
      notes: payload.notes ?? null,
      source: payload.source ?? null,
    })
    .select('id')
    .single();
  throwIfError(error);
  if (!data) throw new ServiceError('Client insert returned no data');
  return data.id as string;
}

export async function updateClient(id: string, payload: Partial<ClientPayload>): Promise<void> {
  if (isDemoMode()) {
    const clientRow = DEMO_CLIENTS.find((c) => c.id === id);
    if (clientRow) Object.assign(clientRow, payload);
    return;
  }

  const client = requireSupabase();
  const { error } = await client
    .from('clients')
    .update({ ...payload, updated_at: new Date().toISOString() })
    .eq('id', id);
  throwIfError(error);
}

export type ConvertLeadMode = { mode: 'new' } | { mode: 'link'; clientId: string };

export async function findClientsByPhone(brokerId: string, phone: string): Promise<Client[]> {
  const normalized = phone.replace(/\D/g, '');
  if (!normalized) return [];

  if (isDemoMode()) {
    return DEMO_CLIENTS.filter(
      (c) => c.broker_id === brokerId && (c.phone?.replace(/\D/g, '') ?? '') === normalized,
    );
  }

  const db = requireSupabase();
  const { data, error } = await db.from('clients').select('*').eq('broker_id', brokerId).eq('phone', phone);
  throwIfError(error);
  return (data ?? []).map((row) => mapClientRow(row as Record<string, unknown>));
}

async function finalizeLeadConversion(
  brokerId: string,
  leadId: string,
  clientId: string,
): Promise<{ clientId: string; created: boolean; alreadyConverted?: boolean }> {
  const db = requireSupabase();
  const { data: updated, error } = await db
    .from('leads')
    .update({
      converted_client_id: clientId,
      status: 'won',
      updated_at: new Date().toISOString(),
    })
    .eq('id', leadId)
    .eq('broker_id', brokerId)
    .is('converted_client_id', null)
    .select('id')
    .maybeSingle();
  throwIfError(error);
  if (updated) return { clientId, created: false };

  const { data: row } = await db
    .from('leads')
    .select('converted_client_id')
    .eq('id', leadId)
    .eq('broker_id', brokerId)
    .maybeSingle();
  const existing = row?.converted_client_id as string | null;
  if (existing) return { clientId: existing, created: false, alreadyConverted: true };
  throw new ServiceError('לא ניתן להשלים את ההמרה. נסו שוב.');
}

export async function convertLeadToClient(
  brokerId: string,
  leadId: string,
  options: ConvertLeadMode,
): Promise<{ clientId: string; created: boolean }> {
  if (isDemoMode()) {
    const lead = DEMO_LEADS.find((l) => l.id === leadId);
    if (!lead) throw new ServiceError('ליד לא נמצא');
    if (lead.converted_client_id) return { clientId: lead.converted_client_id, created: false };

    let clientId: string;
    let created = false;
    if (options.mode === 'link') {
      clientId = options.clientId;
    } else {
      clientId = await createClient(brokerId, {
        full_name: lead.full_name,
        type: 'buyer',
        phone: lead.phone,
        email: lead.email,
        source: lead.source ?? 'המרה מליד',
        notes: lead.notes,
        linked_property_id: lead.property_id,
      });
      created = true;
    }
    lead.converted_client_id = clientId;
    lead.status = 'won';
    return { clientId, created };
  }

  const db = requireSupabase();
  const { data: leadRow, error: leadErr } = await db
    .from('leads')
    .select('*')
    .eq('id', leadId)
    .eq('broker_id', brokerId)
    .maybeSingle();
  throwIfError(leadErr);
  if (!leadRow) throw new ServiceError('ליד לא נמצא');

  const priorClientId = leadRow.converted_client_id as string | null;
  if (priorClientId) return { clientId: priorClientId, created: false };

  let clientId: string;
  let created = false;

  if (options.mode === 'link') {
    const { data: clientRow } = await db
      .from('clients')
      .select('id')
      .eq('id', options.clientId)
      .eq('broker_id', brokerId)
      .maybeSingle();
    if (!clientRow) throw new ServiceError('לקוח לא נמצא או שאין הרשאה');
    clientId = options.clientId;
  } else {
    clientId = await createClient(brokerId, {
      full_name: leadRow.full_name as string,
      type: 'buyer',
      phone: (leadRow.phone as string) || undefined,
      email: (leadRow.email as string | null) ?? undefined,
      source: (leadRow.source as string | null) ?? 'המרה מליד',
      notes: (leadRow.notes as string | null) ?? undefined,
      linked_property_id: (leadRow.property_id as string | null) ?? undefined,
    });
    created = true;
  }

  await finalizeLeadConversion(brokerId, leadId, clientId);
  return { clientId, created };
}

export async function updateLead(
  id: string,
  payload: {
    full_name?: string;
    phone?: string;
    source?: string;
    status?: LeadStatus;
    notes?: string;
    converted_client_id?: string | null;
  },
): Promise<void> {
  if (isDemoMode()) {
    const lead = DEMO_LEADS.find((l) => l.id === id);
    if (lead) Object.assign(lead, payload);
    return;
  }

  const client = requireSupabase();
  const { error } = await client
    .from('leads')
    .update({ ...payload, updated_at: new Date().toISOString() })
    .eq('id', id);
  throwIfError(error);
}

export async function updateLeadStatus(id: string, status: LeadStatus): Promise<void> {
  if (isDemoMode()) {
    const lead = DEMO_LEADS.find((l) => l.id === id);
    if (lead) lead.status = status;
    return;
  }

  const client = requireSupabase();
  const { error } = await client
    .from('leads')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', id);
  throwIfError(error);
}
