import { buildTenantPortalInbox } from '../tenantPortal/mergePortalMessages';
import {
  TENANT_PORTAL_DEMO_DOCUMENTS,
  TENANT_PORTAL_DEMO_LEASE,
  TENANT_PORTAL_DEMO_PROFILE,
  type TenantPortalDemoDocument,
  type TenantPortalDemoLease,
  type TenantPortalDemoMessage,
} from '../tenantPortal/demoPortalData';
import { devTenantFixturesForEmail, listDevPortalDocumentsForTenants } from '../maintenance/opsDevStore';
import { requirementsForTenantType } from '../propertyWorkspace';
import { filterPortalDocumentsByTenantScope, tenantIdsForProfileEmail } from '../tenantPortal/tenantIsolation';
import type { TenantType } from '../../types/domain';
import { fetchTenantDocumentFiles } from './tenantDocumentsService';
import { isDemoMode, isMissingRelation, requireSupabase, throwIfError } from './serviceHelpers';

export type TenantPortalContext = {
  tenantIds: string[];
  orgIds: string[];
  primaryTenantId: string | null;
  tenantName: string;
  propertyId: string | null;
  unitId: string | null;
  tenantType?: TenantType;
  source: 'live' | 'dev';
};

export type TenantPortalSnapshot = {
  profileLabel: string;
  managerLabel: string;
  lease: TenantPortalDemoLease | null;
  messages: TenantPortalDemoMessage[];
  documents: TenantPortalDemoDocument[];
  messageSource: 'live' | 'demo' | 'empty';
  documentSource: 'live' | 'demo' | 'empty';
  context: TenantPortalContext | null;
  unmatched: boolean;
};

function resolveDevTenantPortalContext(
  profileEmail: string | null | undefined,
  profileName: string,
): TenantPortalContext | null {
  const fixtures = devTenantFixturesForEmail(profileEmail);
  if (fixtures.length === 0) return null;
  const primary = fixtures[0]!;
  return {
    tenantIds: fixtures.map((f) => f.id),
    orgIds: [...new Set(fixtures.map((f) => f.org_id))],
    primaryTenantId: primary.id,
    tenantName: primary.full_name || profileName,
    propertyId: primary.property_id,
    unitId: primary.unit_id,
    source: 'dev',
  };
}

export async function resolveTenantPortalContext(
  profileEmail: string | null | undefined,
  profileName: string,
): Promise<TenantPortalContext | null> {
  if (isDemoMode()) {
    return resolveDevTenantPortalContext(profileEmail, profileName);
  }
  const client = requireSupabase();
  const { data, error } = await client.from('tenants').select('id, email, full_name, tenant_type, property_id, unit_id');
  if (error && !isMissingRelation(error)) throwIfError(error);
  const rows = (data ?? []) as Array<{
    id: string;
    email?: string | null;
    full_name?: string;
    tenant_type?: TenantType;
    property_id?: string | null;
    unit_id?: string | null;
  }>;
  const ids = tenantIdsForProfileEmail(profileEmail, rows);
  if (ids.length === 0) {
    return null;
  }
  const primary = rows.find((t) => t.id === ids[0]);
  return {
    tenantIds: ids,
    orgIds: [],
    primaryTenantId: ids[0] ?? null,
    tenantName: primary?.full_name ?? profileName,
    propertyId: primary?.property_id ?? null,
    unitId: primary?.unit_id ?? null,
    tenantType: primary?.tenant_type,
    source: 'live',
  };
}

function fetchDevPortalDocuments(context: TenantPortalContext): TenantPortalDemoDocument[] {
  const tenantSet = new Set(context.tenantIds);
  const orgSet = new Set(context.orgIds);
  const rows = filterPortalDocumentsByTenantScope(
    listDevPortalDocumentsForTenants(context.tenantIds, context.orgIds),
    { tenantIds: tenantSet, orgIds: orgSet },
  );
  return rows.map((d) => ({ label: d.label, status: d.status }));
}

async function fetchLivePortalMessages(tenantIds: string[]): Promise<TenantPortalDemoMessage[] | null> {
  if (tenantIds.length === 0 || isDemoMode()) return null;
  const client = requireSupabase();
  const { data, error } = await client
    .from('tenant_message_recipients')
    .select('id, sent_at, tenant_id, tenant_message_batches(subject, body, created_at)')
    .in('tenant_id', tenantIds)
    .order('sent_at', { ascending: false });

  if (isMissingRelation(error)) return null;
  throwIfError(error);

  const messages: TenantPortalDemoMessage[] = [];
  for (const row of data ?? []) {
    const r = row as unknown as {
      id: string;
      sent_at: string | null;
      tenant_message_batches?: { subject: string; body: string; created_at: string } | null;
    };
    const batch = r.tenant_message_batches;
    if (!batch) continue;
    messages.push({
      id: r.id,
      subject: batch.subject,
      body: batch.body,
      sentAt: r.sent_at ?? batch.created_at,
      channel: 'in_app',
    });
  }
  return messages.length > 0 ? messages : [];
}

async function fetchLivePortalDocuments(
  tenantId: string,
  tenantType?: TenantType,
): Promise<TenantPortalDemoDocument[] | null> {
  try {
    const files = await fetchTenantDocumentFiles(tenantId);
    const required = requirementsForTenantType(tenantType);
    if (required.length === 0 && files.length === 0) return null;
    const uploaded = new Set(files.map((f) => f.requirement_id));
    return required.map((req) => ({
      label: req.label,
      status: uploaded.has(req.id) ? 'uploaded' : 'missing',
    }));
  } catch {
    return null;
  }
}

export async function loadTenantPortalSnapshot(input: {
  profileEmail: string | null | undefined;
  profileName: string;
}): Promise<TenantPortalSnapshot> {
  const demoInbox = buildTenantPortalInbox();
  const context = await resolveTenantPortalContext(input.profileEmail, input.profileName);

  if (!context) {
    if (!isDemoMode()) {
      return {
        profileLabel: input.profileName || 'שוכר',
        managerLabel: 'המנהל של הנכס',
        lease: null,
        messages: [],
        documents: [],
        messageSource: 'empty',
        documentSource: 'empty',
        context: null,
        unmatched: true,
      };
    }
    return {
      profileLabel: TENANT_PORTAL_DEMO_PROFILE.tenantName,
      managerLabel: TENANT_PORTAL_DEMO_PROFILE.managerLabel,
      lease: TENANT_PORTAL_DEMO_LEASE,
      messages: demoInbox,
      documents: TENANT_PORTAL_DEMO_DOCUMENTS,
      messageSource: 'demo',
      documentSource: 'demo',
      context: null,
      unmatched: true,
    };
  }

  const liveMessages =
    context.source === 'dev' ? null : await fetchLivePortalMessages(context.tenantIds);
  const liveDocs =
    context.source === 'dev'
      ? fetchDevPortalDocuments(context)
      : context.primaryTenantId != null
        ? await fetchLivePortalDocuments(context.primaryTenantId, context.tenantType)
        : null;

  let lease: TenantPortalDemoLease | null = isDemoMode() ? TENANT_PORTAL_DEMO_LEASE : null;
  if (context.source === 'dev') {
    const fixture = devTenantFixturesForEmail(input.profileEmail).find((f) => f.id === context.primaryTenantId);
    if (fixture) {
      lease = {
        propertyTitle: fixture.property_id === 'prop-3' ? 'מגדלי השרון (DEV)' : 'משרדים רוטשילד (DEV)',
        unitLabel: fixture.unit_label,
        monthlyRent: 6200,
        endsAt: '2027-06-30T00:00:00+03:00',
        status: 'active',
      };
    }
  } else if (context.propertyId && !isDemoMode()) {
    const client = requireSupabase();
    const { data: leaseRow } = await client
      .from('leases')
      .select('monthly_rent, end_date, property_id, properties(title), property_units(unit_number, unit_name)')
      .eq('tenant_id', context.primaryTenantId!)
      .order('end_date', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (leaseRow) {
      const lr = leaseRow as {
        monthly_rent?: number;
        end_date?: string;
        properties?: { title?: string } | null;
        property_units?: { unit_number?: string; unit_name?: string } | null;
      };
      lease = {
        propertyTitle: lr.properties?.title ?? 'הנכס שלי',
        unitLabel: lr.property_units?.unit_name ?? lr.property_units?.unit_number ?? '—',
        monthlyRent: lr.monthly_rent ?? 0,
        endsAt: lr.end_date ?? new Date().toISOString(),
        status: 'active',
      };
    }
  }

  const useDemoFallback = isDemoMode() || context.source === 'dev';
  return {
    profileLabel: context.tenantName,
    managerLabel: useDemoFallback ? TENANT_PORTAL_DEMO_PROFILE.managerLabel : 'המנהל של הנכס',
    lease,
    messages: liveMessages && liveMessages.length > 0 ? liveMessages : useDemoFallback ? demoInbox : [],
    documents: liveDocs && liveDocs.length > 0 ? liveDocs : useDemoFallback ? TENANT_PORTAL_DEMO_DOCUMENTS : [],
    messageSource: liveMessages && liveMessages.length > 0 ? 'live' : useDemoFallback ? 'demo' : 'empty',
    documentSource: liveDocs && liveDocs.length > 0 ? 'live' : useDemoFallback ? 'demo' : 'empty',
    context,
    unmatched: false,
  };
}