import { DEMO_LEASES, DEMO_MANAGED_PROPERTIES, DEMO_PROPERTIES, DEMO_TENANTS } from '../../data/demoData';
import type { Lease, PaymentMethod, Tenant, TenantStatus, TenantType } from '../../types/domain';
import {
  effectiveClosePrevious,
  hasActiveLeaseConflict,
  renewalLeaseIsActive,
  validateRenewalDateRange,
} from '../leaseRenewalPolicy';
import {
  isLeaseRenewalWriteEnabled,
  isRenewalFinanceCombinedAllowed,
  LEASE_RENEWAL_DISABLED_MESSAGE,
  RENEWAL_FINANCE_COMBINED_BLOCKED_MESSAGE,
} from '../leaseRenewalWrite';
import { rentAmountBasisForLeaseStorage, type FinanceRentAmountBasis } from '../rentVat';
import { isDemoMode, requireSupabase, ServiceError, throwIfError } from './serviceHelpers';
import { overlayIsolatedLeases, overlayIsolatedTenants } from '../aiLease/overlayIsolatedWorkspace';
import { extractDocsFromNotes, parseTenantDocumentFiles, stripDocsFromNotes } from './tenantDocumentsService';
import { normalizeTenantName, stripUnitDisplaySuffix } from '../tenantPicker';
import { updateUnit } from './unitsService';
import { businessTodayYmd } from '../datetimeIl';

type LeaseVatInput = {
  include_vat?: boolean;
  vat_rate?: number;
  /** UI: entered amount includes VAT when include_vat is true. Defaults true (owner gross prices). */
  amount_includes_vat?: boolean;
  monthly_rent_amount_basis?: FinanceRentAmountBasis;
};

function leaseVatColumns(input: LeaseVatInput) {
  const includeVat = input.include_vat === true;
  const monthly_rent_amount_basis =
    input.monthly_rent_amount_basis ??
    rentAmountBasisForLeaseStorage(includeVat, input.amount_includes_vat ?? true);
  return {
    include_vat: includeVat,
    vat_rate: includeVat ? input.vat_rate ?? null : null,
    monthly_rent_amount_basis,
  };
}

type TenantLeaseContext = {
  property_id?: string;
  property_title?: string;
  unit_id?: string;
  unit_number?: string;
  lease_id?: string;
  monthly_rent?: number;
};

function mapTenantFromRow(row: Record<string, unknown>, lease?: TenantLeaseContext): Tenant {
  return {
    id: row.id as string,
    updated_at: row.updated_at as string | undefined,
    full_name: row.full_name as string,
    tenant_type: (row.tenant_type as Tenant['tenant_type'] | null) ?? undefined,
    company_name: (row.company_name as string | null) ?? undefined,
    company_number: (row.company_number as string | null) ?? undefined,
    contact_name: (row.contact_name as string | null) ?? undefined,
    id_number: (row.id_number as string | null) ?? undefined,
    email: (row.email as string | null) ?? undefined,
    phone: (row.phone as string | null) ?? undefined,
    notes: stripDocsFromNotes(row.notes as string | null) || undefined,
    document_files:
      parseTenantDocumentFiles(row.document_files).length > 0
        ? parseTenantDocumentFiles(row.document_files)
        : extractDocsFromNotes(row.notes as string | null),
    status: row.status as Tenant['status'],
    property_id: lease?.property_id ?? (row.property_id as string | undefined),
    property_title: lease?.property_title,
    unit_number: lease?.unit_number,
    unit_id: lease?.unit_id,
    lease_id: lease?.lease_id,
    monthly_rent: lease?.monthly_rent,
  };
}

export type CreateTenantWithLeaseInput = {
  property_id: string;
  unit_id: string;
  tenant_type: TenantType;
  full_name: string;
  id_number?: string;
  company_name?: string;
  company_number?: string;
  contact_name?: string;
  phone?: string;
  email?: string;
  notes?: string;
  start_date: string;
  end_date: string;
  monthly_rent: number;
  include_vat?: boolean;
  vat_rate?: number;
  amount_includes_vat?: boolean;
  payment_method?: PaymentMethod;
  deposit?: number;
  pending_document_names?: string[];
};

export type CreateTenantWithoutLeaseInput = Omit<
  CreateTenantWithLeaseInput,
  'start_date' | 'end_date' | 'monthly_rent'
>;

function mapLeaseRow(row: Record<string, unknown>): Lease {
  return {
    id: row.id as string,
    property_id: row.property_id as string,
    updated_at: row.updated_at as string | undefined,
    property_title: (row.properties as { title?: string } | null)?.title,
    unit_id: (row.unit_id as string | null) ?? undefined,
    unit_number: (row.property_units as { unit_number?: string; monthly_rent?: number | null } | null)
      ?.unit_number,
    unit_monthly_rent:
      (row.property_units as { monthly_rent?: number | null } | null)?.monthly_rent ?? undefined,
    tenant_id: row.tenant_id as string,
    tenant_name: (row.tenants as { full_name?: string } | null)?.full_name ?? '',
    start_date: row.start_date as string,
    end_date: row.end_date as string,
    monthly_rent: row.monthly_rent as number,
    deposit: (row.deposit as number | null) ?? undefined,
    is_active: row.is_active as boolean,
    include_vat: (row.include_vat as boolean | null) ?? undefined,
    vat_rate: (row.vat_rate as number | null) ?? undefined,
    monthly_rent_amount_basis:
      (row.monthly_rent_amount_basis as Lease['monthly_rent_amount_basis']) ?? undefined,
    payment_method: (row.payment_method as PaymentMethod | null) ?? undefined,
    payment_frequency: (row.payment_frequency as string | null) ?? null,
    payment_day: (row.payment_day as number | null) ?? null,
    index_linked: (row.index_linked as boolean | null) ?? null,
    special_terms: (row.special_terms as string | null) ?? null,
    notice_period_days: (row.notice_period_days as number | null) ?? null,
    security_deposit_amount: (row.security_deposit_amount as number | null) ?? null,
    security_deposit_details: (row.security_deposit_details as string | null) ?? null,
    terms: (row.terms as Record<string, unknown> | null) ?? null,
    terminated_date: (row.terminated_date as string | null) ?? null,
  };
}

export async function fetchLeasesForProperties(
  propertyIds: string[],
  options?: { includeInactive?: boolean },
): Promise<Lease[]> {
  if (!propertyIds.length) return [];
  if (isDemoMode()) {
    return overlayIsolatedLeases(DEMO_LEASES.filter((l) => propertyIds.includes(l.property_id)));
  }

  const client = requireSupabase();
  let query = client
    .from('leases')
    .select('*, properties(title), property_units(unit_number, monthly_rent), tenants(full_name)')
    .in('property_id', propertyIds)
    .order('start_date', { ascending: false });
  if (!options?.includeInactive) query = query.neq('is_active', false);
  const { data, error } = await query;

  throwIfError(error);

  return (data ?? []).map((row) => mapLeaseRow(row as Record<string, unknown>));
}

export async function fetchTenantsForProperties(
  propertyIds: string[],
  managerId?: string,
): Promise<Tenant[]> {
  if (!propertyIds.length) return [];
  if (isDemoMode()) {
    const seen = new Set<string>();
    const out: Tenant[] = [];
    for (const lease of DEMO_LEASES) {
      if (!propertyIds.includes(lease.property_id) || !lease.tenant_id) continue;
      if (seen.has(lease.tenant_id)) continue;
      const tenant = DEMO_TENANTS.find((t) => t.id === lease.tenant_id);
      if (!tenant) continue;
      seen.add(lease.tenant_id);
      out.push({
        ...tenant,
        property_id: lease.property_id,
        property_title: lease.property_title,
        unit_id: lease.is_active ? lease.unit_id : undefined,
        lease_id: lease.is_active ? lease.id : undefined,
        unit_number: lease.is_active ? lease.unit_number : undefined,
      });
    }
    return overlayIsolatedTenants(
      out.sort((a, b) => a.full_name.localeCompare(b.full_name, 'he')),
      overlayIsolatedLeases(DEMO_LEASES.filter((l) => propertyIds.includes(l.property_id))),
    );
  }

  const client = requireSupabase();
  const { data, error } = await client
    .from('leases')
    .select(
      'id, property_id, unit_id, tenant_id, is_active, monthly_rent, tenants(*), properties(title), property_units(unit_number, monthly_rent)',
    )
    .in('property_id', propertyIds)
    .order('is_active', { ascending: false })
    .order('updated_at', { ascending: false });

  if (error) {
    console.warn('[fetchTenantsForProperties]', error.message);
    return [];
  }

  type Agg = {
    tenant: Tenant;
    unitNumbers: string[];
    unitIds: string[];
    leaseIds: string[];
    propertyIds: Set<string>;
    propertyTitles: Map<string, string>;
    totalRent: number;
  };
  const byTenant = new Map<string, Agg>();

  const findAggByUnitId = (unitId: string): Agg | undefined => {
    for (const agg of byTenant.values()) {
      if (agg.unitIds.includes(unitId)) return agg;
    }
    return undefined;
  };

  const trackProperty = (agg: Agg, propertyId: string, title?: string) => {
    agg.propertyIds.add(propertyId);
    if (title) agg.propertyTitles.set(propertyId, title);
  };

  for (const row of data ?? []) {
    const tenantId = row.tenant_id as string | null;
    if (!tenantId) continue;

    const rawTenant = row.tenants as Record<string, unknown> | Record<string, unknown>[] | null;
    const tenantRow = Array.isArray(rawTenant) ? rawTenant[0] : rawTenant;
    if (!tenantRow) continue;

    const isActive = row.is_active !== false;
    const unitNum = (row.property_units as { unit_number?: string } | null)?.unit_number;
    const unitId = (row.unit_id as string | null) ?? undefined;
    const leaseId = row.id as string;
    const monthlyRent = (row.monthly_rent as number | null) ?? 0;
    const propertyId = row.property_id as string;
    const propertyTitle = (row.properties as { title?: string } | null)?.title;

    let agg = byTenant.get(tenantId);
    if (!agg) {
      agg = {
        tenant: mapTenantFromRow(tenantRow, {
          property_id: propertyId,
          property_title: propertyTitle,
          unit_number: isActive ? unitNum : undefined,
          unit_id: isActive ? unitId : undefined,
          lease_id: isActive ? leaseId : undefined,
          monthly_rent: isActive ? monthlyRent : undefined,
        }),
        unitNumbers: isActive && unitNum ? [unitNum] : [],
        unitIds: isActive && unitId ? [unitId] : [],
        leaseIds: isActive ? [leaseId] : [],
        propertyIds: new Set<string>(),
        propertyTitles: new Map<string, string>(),
        totalRent: isActive ? monthlyRent : 0,
      };
      trackProperty(agg, propertyId, propertyTitle);
      byTenant.set(tenantId, agg);
    } else {
      trackProperty(agg, propertyId, propertyTitle);
      if (isActive) {
        if (unitNum && !agg.unitNumbers.includes(unitNum)) agg.unitNumbers.push(unitNum);
        if (unitId && !agg.unitIds.includes(unitId)) agg.unitIds.push(unitId);
        if (!agg.leaseIds.includes(leaseId)) agg.leaseIds.push(leaseId);
        agg.totalRent += monthlyRent;
        if (!agg.tenant.lease_id) {
          agg.tenant = {
            ...agg.tenant,
            property_id: propertyId,
            property_title: propertyTitle,
            unit_number: unitNum,
            unit_id: unitId,
            lease_id: leaseId,
            monthly_rent: monthlyRent,
          };
        }
      }
    }
  }

  const { data: unitRows, error: unitErr } = await client
    .from('property_units')
    .select('id, property_id, unit_number, unit_name, tenant_id, unit_status, tenants(*)')
    .in('property_id', propertyIds)
    .not('tenant_id', 'is', null);
  if (unitErr) {
    console.warn('[fetchTenantsForProperties] unit assignments', unitErr.message);
  }

  for (const row of unitRows ?? []) {
    const tenantId = row.tenant_id as string | null;
    if (!tenantId) continue;
    const rawTenant = row.tenants as Record<string, unknown> | Record<string, unknown>[] | null;
    const tenantRow = Array.isArray(rawTenant) ? rawTenant[0] : rawTenant;
    if (!tenantRow) continue;

    const unitNum = row.unit_number as string;
    const unitId = row.id as string;
    const isOccupied = row.unit_status === 'occupied';

    const propertyId = row.property_id as string;
    let agg = byTenant.get(tenantId);
    if (!agg) {
      agg = {
        tenant: mapTenantFromRow(tenantRow, {
          property_id: propertyId,
          unit_number: isOccupied ? unitNum : undefined,
          unit_id: isOccupied ? unitId : undefined,
        }),
        unitNumbers: isOccupied ? [unitNum] : [],
        unitIds: isOccupied ? [unitId] : [],
        leaseIds: [],
        propertyIds: new Set<string>(),
        propertyTitles: new Map<string, string>(),
        totalRent: 0,
      };
      trackProperty(agg, propertyId);
      byTenant.set(tenantId, agg);
    } else if (isOccupied) {
      trackProperty(agg, propertyId);
      if (!agg.unitNumbers.includes(unitNum)) agg.unitNumbers.push(unitNum);
      if (!agg.unitIds.includes(unitId)) agg.unitIds.push(unitId);
      if (!agg.tenant.unit_id) {
        agg.tenant = {
          ...agg.tenant,
          property_id: row.property_id as string,
          unit_number: unitNum,
          unit_id: unitId,
        };
      }
    }
  }

  if (managerId) {
    const { data: orphans } = await client
      .from('property_units')
      .select('id, property_id, unit_number, unit_name')
      .in('property_id', propertyIds)
      .eq('unit_status', 'occupied')
      .is('tenant_id', null)
      .not('unit_name', 'is', null);

    if (orphans?.length) {
      const { data: mgrTenants } = await client
        .from('tenants')
        .select('*')
        .or(`manager_id.eq.${managerId},broker_id.eq.${managerId}`);

      for (const orphan of orphans) {
        const label = stripUnitDisplaySuffix(orphan.unit_name as string);
        const norm = normalizeTenantName(label);
        const match = (mgrTenants ?? []).find((t) => {
          const fn = normalizeTenantName((t.full_name as string) ?? '');
          return fn === norm || fn.includes(norm) || norm.includes(fn);
        });

        const unitNum = orphan.unit_number as string;
        const unitId = orphan.id as string;
        const propertyId = orphan.property_id as string;

        if (match) {
          const tenantId = match.id as string;
          let agg = byTenant.get(tenantId);
          if (!agg) {
            agg = {
              tenant: mapTenantFromRow(match as Record<string, unknown>, {
                property_id: propertyId,
                unit_number: unitNum,
                unit_id: unitId,
              }),
              unitNumbers: [unitNum],
              unitIds: [unitId],
              leaseIds: [],
              propertyIds: new Set([propertyId]),
              propertyTitles: new Map<string, string>(),
              totalRent: 0,
            };
            byTenant.set(tenantId, agg);
          } else if (!agg.unitNumbers.includes(unitNum)) {
            agg.unitNumbers.push(unitNum);
            agg.unitIds.push(unitId);
          }
        } else if (findAggByUnitId(unitId)) {
          continue;
        } else {
          const syntheticId = `__unit__${unitId}`;
          if (byTenant.has(syntheticId)) continue;
          byTenant.set(syntheticId, {
            tenant: {
              id: syntheticId,
              full_name: label,
              status: 'active',
              property_id: propertyId,
              unit_id: unitId,
              unit_number: unitNum,
            },
            unitNumbers: [unitNum],
            unitIds: [unitId],
            leaseIds: [],
            propertyIds: new Set([propertyId]),
            propertyTitles: new Map<string, string>(),
            totalRent: 0,
          });
        }
      }
    }
  }

  const tenants: Tenant[] = [...byTenant.values()].map((agg) => {
    const sortedUnits = [...agg.unitNumbers].sort((a, b) => a.localeCompare(b, 'he', { numeric: true }));
    const property_ids = [...agg.propertyIds];
    const property_titles = property_ids
      .map((id) => agg.propertyTitles.get(id))
      .filter((t): t is string => Boolean(t));
    const primaryPropertyId = property_ids[0] ?? agg.tenant.property_id;
    return {
      ...agg.tenant,
      property_id: primaryPropertyId,
      property_title: property_titles[0] ?? agg.tenant.property_title,
      property_ids,
      property_titles,
      unit_numbers: sortedUnits,
      unit_number: sortedUnits.length > 0 ? sortedUnits.join(' · ') : agg.tenant.unit_number,
      unit_id: agg.unitIds[0] ?? agg.tenant.unit_id,
      lease_id: agg.leaseIds[0] ?? agg.tenant.lease_id,
    };
  });

  return tenants.sort((a, b) => a.full_name.localeCompare(b.full_name, 'he'));
}

export async function fetchLeases(managerId?: string): Promise<Lease[]> {
  if (isDemoMode()) return overlayIsolatedLeases(DEMO_LEASES);

  const client = requireSupabase();
  let query = client
    .from('leases')
    .select('*, properties(title), property_units(unit_number, monthly_rent), tenants(full_name)')
    .order('start_date', { ascending: false });

  if (managerId) query = query.eq('manager_id', managerId);

  const { data, error } = await query;
  throwIfError(error);

  return (data ?? []).map((row) => mapLeaseRow(row as Record<string, unknown>));
}

export async function createTenant(
  managerId: string,
  payload: { full_name: string; phone?: string; email?: string; property_id?: string },
): Promise<string> {
  const propertyTitle = payload.property_id
    ? DEMO_MANAGED_PROPERTIES.find((p) => p.id === payload.property_id)?.title
    : undefined;

  if (isDemoMode()) {
    const id = `tenant-${Date.now()}`;
    DEMO_TENANTS.unshift({
      id,
      full_name: payload.full_name,
      company_name: payload.full_name,
      email: payload.email,
      phone: payload.phone,
      status: 'active',
      property_title: propertyTitle,
    });
    return id;
  }

  const client = requireSupabase();
  const { data, error } = await client
    .from('tenants')
    .insert({
      manager_id: managerId,
      broker_id: managerId,
      full_name: payload.full_name,
      company_name: payload.full_name,
      email: payload.email,
      phone: payload.phone,
      status: 'active',
    })
    .select('id')
    .single();
  throwIfError(error);
  if (!data) throw new ServiceError('Tenant insert returned no data');
  return data.id as string;
}

/** Creates a tenant record without a lease and without occupying the unit. */
export async function createTenantWithoutLease(
  userId: string,
  input: CreateTenantWithoutLeaseInput,
): Promise<string> {
  const displayName =
    input.tenant_type === 'company' ?
      (input.company_name?.trim() || input.full_name.trim())
    : input.full_name.trim();
  const propertyTitle = DEMO_MANAGED_PROPERTIES.find((p) => p.id === input.property_id)?.title;

  if (isDemoMode()) {
    const tenantId = `tenant-${Date.now()}`;
    DEMO_TENANTS.unshift({
      id: tenantId,
      full_name: displayName,
      tenant_type: input.tenant_type,
      company_name: input.company_name ?? displayName,
      email: input.email,
      phone: input.phone,
      status: 'active',
      property_title: propertyTitle,
      property_id: input.property_id,
      unit_id: input.unit_id,
    });
    return tenantId;
  }

  const client = requireSupabase();
  const { data, error } = await client
    .from('tenants')
    .insert({
      manager_id: userId,
      broker_id: userId,
      full_name: displayName,
      tenant_type: input.tenant_type,
      id_number: input.id_number?.trim() || null,
      company_name: input.tenant_type === 'company' ? input.company_name?.trim() || displayName : displayName,
      company_number: input.company_number?.trim() || null,
      contact_name: input.contact_name?.trim() || null,
      phone: input.phone?.trim() || null,
      email: input.email?.trim() || null,
      notes: input.notes?.trim() || null,
      status: 'active',
    })
    .select('id')
    .single();
  throwIfError(error);
  if (!data) throw new ServiceError('Tenant insert returned no data');
  return data.id as string;
}

async function checkUnitForLease(
  input: Pick<AttachTenantToUnitInput, 'property_id' | 'unit_id' | 'start_date' | 'end_date'>,
  currentId?: string,
): Promise<void> {
  const datesError = validateRenewalDateRange(input.start_date, input.end_date);
  if (datesError) throw new ServiceError(datesError);
  if (!input.property_id || !input.unit_id) throw new ServiceError('יש לבחור נכס ויחידה.');
  const today = businessTodayYmd();
  if (input.start_date > today || (!currentId && input.end_date < today)) {
    throw new ServiceError('הוספת חוזה פעיל דורשת תקופה נוכחית. לחוזה עתידי השתמשו בייבוא חוזה.');
  }
  if (isDemoMode()) return;
  const client = requireSupabase();
  const { data: unit, error } = await client.from('property_units')
    .select('id, unit_status').eq('id', input.unit_id).eq('property_id', input.property_id).maybeSingle();
  throwIfError(error);
  if (!unit || !['available', 'reserved'].includes(unit.unit_status)) {
    throw new ServiceError('היחידה אינה פנויה או אינה משויכת לנכס.');
  }
  const { data: leases, error: readError } = await client.from('leases')
    .select('id, is_active, start_date, end_date').eq('unit_id', input.unit_id).is('terminated_date', null);
  throwIfError(readError);
  if (unit.unit_status === 'reserved' && leases?.some((lease) => lease.start_date > today)) {
    throw new ServiceError('קיים חוזה עתידי ליחידה שמורה. בדקו את השיוך לפני יצירת חוזה נוסף.');
  }
  if (leases?.some((lease) => lease.id !== currentId && (lease.is_active ||
      (lease.start_date > today && lease.start_date <= input.end_date && lease.end_date >= input.start_date)))) {
    throw new ServiceError('כבר קיים חוזה פעיל או חוזה עתידי חופף ליחידה.');
  }
}

export async function createTenantWithLease(
  userId: string,
  input: CreateTenantWithLeaseInput,
): Promise<{ tenantId: string; leaseId: string }> {
  await checkUnitForLease(input);
  const docNote =
    input.pending_document_names?.length ?
      `\nמסמכים שנבחרו (העלאה לכספת בקרוב): ${input.pending_document_names.join(', ')}`
    : '';
  const notes = [input.notes?.trim(), docNote.trim()].filter(Boolean).join('\n') || undefined;

  const displayName =
    input.tenant_type === 'company' ?
      (input.company_name?.trim() || input.full_name.trim())
    : input.full_name.trim();

  if (isDemoMode()) {
    const tenantId = `tenant-${Date.now()}`;
    const leaseId = `lease-${Date.now()}`;
    const propertyTitle = DEMO_MANAGED_PROPERTIES.find((p) => p.id === input.property_id)?.title;

    DEMO_TENANTS.unshift({
      id: tenantId,
      full_name: displayName,
      tenant_type: input.tenant_type,
      company_name: input.company_name ?? displayName,
      email: input.email,
      phone: input.phone,
      status: 'active',
      property_title: propertyTitle,
      property_id: input.property_id,
      unit_id: input.unit_id,
      lease_id: leaseId,
      monthly_rent: input.monthly_rent,
    });

    DEMO_LEASES.unshift({
      id: leaseId,
      property_id: input.property_id,
      property_title: propertyTitle,
      unit_id: input.unit_id,
      tenant_id: tenantId,
      tenant_name: displayName,
      start_date: input.start_date,
      end_date: input.end_date,
      monthly_rent: input.monthly_rent,
      deposit: input.deposit,
      is_active: true,
      payment_method: input.payment_method,
    });

    for (const property of DEMO_PROPERTIES) {
      const unit = property.units.find((u) => u.id === input.unit_id);
      if (unit) {
        unit.unit_status = 'occupied';
        unit.tenant_id = tenantId;
        unit.tenant_name = displayName;
        unit.lease_id = leaseId;
        unit.monthly_rent = input.monthly_rent;
        property.occupiedUnits = property.units.filter((u) => u.unit_status === 'occupied').length;
        break;
      }
    }

    return { tenantId, leaseId };
  }

  const client = requireSupabase();

  const tenantRow: Record<string, unknown> = {
    manager_id: userId,
    broker_id: userId,
    full_name: displayName,
    tenant_type: input.tenant_type,
    id_number: input.id_number?.trim() || null,
    company_name: input.tenant_type === 'company' ? input.company_name?.trim() || displayName : displayName,
    company_number: input.company_number?.trim() || null,
    contact_name: input.contact_name?.trim() || null,
    phone: input.phone?.trim() || null,
    email: input.email?.trim() || null,
    notes: notes ?? null,
    status: 'active',
  };

  const { data: tenantData, error: tenantError } = await client
    .from('tenants')
    .insert(tenantRow)
    .select('id')
    .single();
  throwIfError(tenantError);
  if (!tenantData) throw new ServiceError('Tenant insert returned no data');
  const tenantId = tenantData.id as string;

  const { data: leaseData, error: leaseError } = await client
    .from('leases')
    .insert({
      manager_id: userId,
      property_id: input.property_id,
      unit_id: input.unit_id,
      tenant_id: tenantId,
      start_date: input.start_date,
      end_date: input.end_date,
      monthly_rent: input.monthly_rent,
      ...leaseVatColumns(input),
      deposit: input.deposit ?? null,
      payment_method: input.payment_method ?? null,
      is_active: true,
    })
    .select('id')
    .single();
  throwIfError(leaseError);
  if (!leaseData) throw new ServiceError('Lease insert returned no data');

  await updateUnit(input.unit_id, {
    unit_status: 'occupied',
    tenant_id: tenantId,
    monthly_rent: input.monthly_rent,
  });

  return { tenantId, leaseId: leaseData.id as string };
}

export type AttachTenantToUnitInput = {
  property_id: string;
  unit_id: string;
  tenant_id: string;
  tenant_name: string;
  start_date: string;
  end_date: string;
  monthly_rent: number;
  include_vat?: boolean;
  vat_rate?: number;
  amount_includes_vat?: boolean;
  deposit?: number;
  payment_method?: PaymentMethod;
};

/** Link an existing tenant to a newly created unit via active lease. */
export async function attachTenantToUnit(userId: string, input: AttachTenantToUnitInput): Promise<string> {
  await checkUnitForLease(input);
  const propertyTitle = DEMO_MANAGED_PROPERTIES.find((p) => p.id === input.property_id)?.title;

  if (isDemoMode()) {
    const leaseId = `lease-${Date.now()}`;
    DEMO_LEASES.unshift({
      id: leaseId,
      property_id: input.property_id,
      property_title: propertyTitle,
      unit_id: input.unit_id,
      tenant_id: input.tenant_id,
      tenant_name: input.tenant_name,
      start_date: input.start_date,
      end_date: input.end_date,
      monthly_rent: input.monthly_rent,
      deposit: input.deposit,
      is_active: true,
    });
    await updateUnit(input.unit_id, {
      unit_status: 'occupied',
      tenant_id: input.tenant_id,
      monthly_rent: input.monthly_rent,
    });
    return leaseId;
  }

  const client = requireSupabase();
  const { data, error } = await client
    .from('leases')
    .insert({
      manager_id: userId,
      property_id: input.property_id,
      unit_id: input.unit_id,
      tenant_id: input.tenant_id,
      start_date: input.start_date,
      end_date: input.end_date,
      monthly_rent: input.monthly_rent,
      ...leaseVatColumns(input),
      deposit: input.deposit ?? null,
      payment_method: input.payment_method ?? null,
      is_active: true,
    })
    .select('id')
    .single();
  throwIfError(error);
  if (!data) throw new ServiceError('Lease insert returned no data');

  await updateUnit(input.unit_id, {
    unit_status: 'occupied',
    tenant_id: input.tenant_id,
    monthly_rent: input.monthly_rent,
  });

  return data.id as string;
}

export async function createLease(
  managerId: string,
  payload: {
    property_id: string;
    tenant_name: string;
    monthly_rent: number;
    start_date: string;
    end_date: string;
    include_vat?: boolean;
    vat_rate?: number;
    amount_includes_vat?: boolean;
  },
): Promise<string> {
  const propertyTitle = DEMO_MANAGED_PROPERTIES.find((p) => p.id === payload.property_id)?.title;

  if (isDemoMode()) {
    const id = `lease-${Date.now()}`;
    DEMO_LEASES.unshift({
      id,
      property_id: payload.property_id,
      property_title: propertyTitle,
      tenant_id: `tenant-${Date.now()}`,
      tenant_name: payload.tenant_name,
      start_date: payload.start_date,
      end_date: payload.end_date,
      monthly_rent: payload.monthly_rent,
      is_active: true,
    });
    return id;
  }

  const client = requireSupabase();
  const { data, error } = await client
    .from('leases')
    .insert({
      manager_id: managerId,
      property_id: payload.property_id,
      monthly_rent: payload.monthly_rent,
      start_date: payload.start_date,
      end_date: payload.end_date,
      ...leaseVatColumns(payload),
      is_active: true,
    })
    .select('id')
    .single();
  throwIfError(error);
  if (!data) throw new ServiceError('Lease insert returned no data');
  return data.id as string;
}

export type RenewalLeaseInput = {
  previous_lease_id: string;
  property_id: string;
  tenant_id: string;
  tenant_name: string;
  unit_id?: string;
  start_date: string;
  end_date: string;
  monthly_rent: number;
  include_vat?: boolean;
  vat_rate?: number;
  amount_includes_vat?: boolean;
  monthly_rent_amount_basis?: FinanceRentAmountBasis;
  /** When true, marks the previous lease inactive (history preserved). */
  close_previous?: boolean;
};

/** Creates a new lease for renewal and optionally closes the previous one — no in-place overwrite. */
export async function createRenewalLease(managerId: string, input: RenewalLeaseInput): Promise<string> {
  if (!isLeaseRenewalWriteEnabled()) {
    throw new ServiceError(LEASE_RENEWAL_DISABLED_MESSAGE);
  }
  if (!isRenewalFinanceCombinedAllowed()) {
    throw new ServiceError(RENEWAL_FINANCE_COMBINED_BLOCKED_MESSAGE);
  }
  const rangeError = validateRenewalDateRange(input.start_date, input.end_date);
  if (rangeError) throw new ServiceError(rangeError);

  const closePrevious = effectiveClosePrevious(input.close_previous !== false, input.start_date);
  const newIsActive = renewalLeaseIsActive(input.start_date);
  const propertyTitle = DEMO_MANAGED_PROPERTIES.find((p) => p.id === input.property_id)?.title;

  if (isDemoMode()) {
    const conflict = hasActiveLeaseConflict(
      DEMO_LEASES,
      input.unit_id,
      closePrevious ? [input.previous_lease_id] : [],
      newIsActive,
    );
    if (conflict) throw new ServiceError(conflict);

    const id = `lease-${Date.now()}`;
    DEMO_LEASES.unshift({
      id,
      property_id: input.property_id,
      property_title: propertyTitle,
      unit_id: input.unit_id,
      tenant_id: input.tenant_id,
      tenant_name: input.tenant_name,
      start_date: input.start_date,
      end_date: input.end_date,
      monthly_rent: input.monthly_rent,
      is_active: newIsActive,
      include_vat: input.include_vat,
      vat_rate: input.vat_rate,
    });
    if (closePrevious) {
      const prev = DEMO_LEASES.find((l) => l.id === input.previous_lease_id);
      if (prev) prev.is_active = false;
    }
    return id;
  }

  const client = requireSupabase();
  const previous = await fetchLeaseById(input.previous_lease_id);
  if (!previous) throw new ServiceError('החוזה הקודם לא נמצא');

  let activeOnUnit: Pick<Lease, 'id' | 'unit_id' | 'is_active'>[] = [];
  if (input.unit_id) {
    const { data: rows, error: listError } = await client
      .from('leases')
      .select('id, unit_id, is_active')
      .eq('unit_id', input.unit_id)
      .eq('is_active', true);
    throwIfError(listError);
    activeOnUnit = (rows ?? []) as Pick<Lease, 'id' | 'unit_id' | 'is_active'>[];
  }

  const conflict = hasActiveLeaseConflict(
    activeOnUnit,
    input.unit_id,
    closePrevious ? [input.previous_lease_id] : [],
    newIsActive,
  );
  if (conflict) throw new ServiceError(conflict);

  const { isFinanceLedgerEnabled } = await import('../productCapabilities');
  if (isFinanceLedgerEnabled() && isRenewalFinanceCombinedAllowed()) {
    const idempotencyKey = `renew:${input.previous_lease_id}:${input.start_date}:${input.end_date}`;
    const { data: rpcId, error: rpcErr } = await client.rpc('renew_lease_with_finance_atomic', {
      p_previous_lease_id: input.previous_lease_id,
      p_start_date: input.start_date,
      p_end_date: input.end_date,
      p_monthly_rent: input.monthly_rent,
      p_close_previous: closePrevious,
      p_include_vat: input.include_vat === true,
      p_vat_rate: input.include_vat === true ? input.vat_rate ?? null : null,
      p_copy_finance: true,
      p_idempotency_key: idempotencyKey,
    });
    if (rpcErr) {
      const msg = String(rpcErr.message ?? '');
      if (msg.includes('does not exist') || msg.includes('42883')) {
        throw new ServiceError(
          'חידוש אטומי עם העתקה פיננסית דורש מיגרציית renew_lease_with_finance_atomic בשרת.',
        );
      }
      throwIfError(rpcErr);
    }
    if (!rpcId) throw new ServiceError('Renewal RPC returned no id');
    return rpcId as string;
  }

  const { data, error } = await client
    .from('leases')
    .insert({
      manager_id: managerId,
      property_id: input.property_id,
      unit_id: input.unit_id ?? null,
      tenant_id: input.tenant_id,
      start_date: input.start_date,
      end_date: input.end_date,
      monthly_rent: input.monthly_rent,
      ...leaseVatColumns(input),
      is_active: newIsActive,
    })
    .select('id')
    .single();
  throwIfError(error);
  if (!data) throw new ServiceError('Renewal lease insert returned no data');

  const newId = data.id as string;

  if (closePrevious) {
    try {
      await updateLease(input.previous_lease_id, { is_active: false });
    } catch (closeErr) {
      await updateLease(newId, { is_active: false });
      throw closeErr;
    }
  }

  if (isFinanceLedgerEnabled()) {
    const { copyRenewalFinanceTerms } = await import('./financeLedgerService');
    try {
      await copyRenewalFinanceTerms(managerId, input.previous_lease_id, newId);
    } catch (copyErr) {
      await updateLease(newId, { is_active: false });
      if (closePrevious) {
        await updateLease(input.previous_lease_id, { is_active: true });
      }
      throw copyErr;
    }
  }

  return newId;
}

export async function fetchTenants(managerId?: string): Promise<Tenant[]> {
  if (isDemoMode()) {
    return overlayIsolatedTenants(
      DEMO_TENANTS.map((tenant) => {
        const lease = DEMO_LEASES.find((l) => l.tenant_id === tenant.id && l.is_active);
        return {
          ...tenant,
          property_id: lease?.property_id,
          unit_id: lease?.unit_id,
          lease_id: lease?.id,
        };
      }),
      overlayIsolatedLeases(DEMO_LEASES),
    );
  }

  const client = requireSupabase();
  let query = client.from('tenants').select('*').order('full_name');
  if (managerId) query = query.or(`manager_id.eq.${managerId},broker_id.eq.${managerId}`);

  const { data, error } = await query;
  throwIfError(error);

  let leaseByTenant = new Map<
    string,
    { property_id: string; unit_id?: string; lease_id: string; unit_number?: string; property_title?: string }
  >();

  if (managerId && data?.length) {
    const { data: leases, error: leasesError } = await client
      .from('leases')
      .select('id, tenant_id, property_id, unit_id, property_units(unit_number), properties(title)')
      .eq('manager_id', managerId)
      .eq('is_active', true);
    throwIfError(leasesError);
    for (const lease of leases ?? []) {
      if (!lease.tenant_id) continue;
      leaseByTenant.set(lease.tenant_id as string, {
        property_id: lease.property_id as string,
        unit_id: (lease.unit_id as string | null) ?? undefined,
        lease_id: lease.id as string,
        unit_number: (lease.property_units as { unit_number?: string } | null)?.unit_number,
        property_title: (lease.properties as { title?: string } | null)?.title,
      });
    }
  }

  return (data ?? []).map((row) => {
    const lease = leaseByTenant.get(row.id as string);
    return mapTenantFromRow(row as Record<string, unknown>, lease);
  });
}

export async function fetchLeaseById(id: string): Promise<Lease | undefined> {
  const leases = await fetchLeases();
  return leases.find((l) => l.id === id);
}
export async function fetchTenantById(id: string, managerId?: string): Promise<Tenant | undefined> {
  if (isDemoMode()) {
    const tenants = await fetchTenants(managerId);
    return tenants.find((t) => t.id === id);
  }

  const client = requireSupabase();
  const { data, error } = await client.from('tenants').select('*').eq('id', id).maybeSingle();
  throwIfError(error);
  if (!data) return undefined;

  let leaseCtx: TenantLeaseContext | undefined;
  if (managerId) {
    const leaseSelect =
      'id, property_id, unit_id, monthly_rent, property_units(unit_number), properties(title)';
    const { data: activeLease } = await client
      .from('leases')
      .select(leaseSelect)
      .eq('tenant_id', id)
      .eq('manager_id', managerId)
      .eq('is_active', true)
      .limit(1)
      .maybeSingle();
    let lease = activeLease;
    if (!lease) {
      const { data: recentLease } = await client
        .from('leases')
        .select(leaseSelect)
        .eq('tenant_id', id)
        .eq('manager_id', managerId)
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      lease = recentLease;
    }

    if (lease) {
      leaseCtx = {
        property_id: lease.property_id as string,
        unit_id: (lease.unit_id as string | null) ?? undefined,
        lease_id: lease.id as string,
        monthly_rent: lease.monthly_rent as number,
        unit_number: (lease.property_units as { unit_number?: string } | null)?.unit_number,
        property_title: (lease.properties as { title?: string } | null)?.title,
      };
    }
  }

  return mapTenantFromRow(data as Record<string, unknown>, leaseCtx);
}
export type TenantUpdatePayload = {
  full_name?: string;
  phone?: string;
  email?: string;
  status?: TenantStatus;
  tenant_type?: TenantType;
  id_number?: string;
  company_name?: string;
  company_number?: string;
  contact_name?: string;
  notes?: string;
};

export async function updateTenant(id: string, payload: TenantUpdatePayload, expectedUpdatedAt?: string): Promise<void> {
  if (isDemoMode()) {
    const tenant = DEMO_TENANTS.find((t) => t.id === id);
    if (tenant) {
      if (payload.full_name !== undefined) tenant.full_name = payload.full_name;
      if (payload.company_name !== undefined) tenant.company_name = payload.company_name;
      if (payload.phone !== undefined) tenant.phone = payload.phone;
      if (payload.email !== undefined) tenant.email = payload.email;
      if (payload.status !== undefined) tenant.status = payload.status;
      if (payload.tenant_type !== undefined) tenant.tenant_type = payload.tenant_type;
    }
    return;
  }
  const client = requireSupabase();
  const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (payload.full_name !== undefined) update.full_name = payload.full_name;
  if (payload.company_name !== undefined) update.company_name = payload.company_name;
  if (payload.phone !== undefined) update.phone = payload.phone;
  if (payload.email !== undefined) update.email = payload.email;
  if (payload.status !== undefined) update.status = payload.status;
  if (payload.tenant_type !== undefined) update.tenant_type = payload.tenant_type;
  if (payload.id_number !== undefined) update.id_number = payload.id_number;
  if (payload.company_number !== undefined) update.company_number = payload.company_number;
  if (payload.contact_name !== undefined) update.contact_name = payload.contact_name;
  if (payload.notes !== undefined) update.notes = payload.notes;
  let query = client.from('tenants').update(update).eq('id', id);
  if (expectedUpdatedAt) query = query.eq('updated_at', expectedUpdatedAt);
  const { data, error } = await query.select('id').maybeSingle();
  throwIfError(error);
  if (!data) throw new ServiceError('השוכר לא עודכן. רעננו את הנתונים ובדקו את הרשאות העריכה.');
}

export type LeaseUpdatePayload = {
  monthly_rent?: number;
  start_date?: string;
  end_date?: string;
  deposit?: number;
  is_active?: boolean;
  unit_id?: string;
  payment_method?: PaymentMethod;
  include_vat?: boolean;
  vat_rate?: number | null;
  amount_includes_vat?: boolean;
};

export async function updateLease(id: string, payload: LeaseUpdatePayload, expectedUpdatedAt?: string): Promise<void> {
  if (isDemoMode()) {
    const lease = DEMO_LEASES.find((l) => l.id === id);
    if (lease) Object.assign(lease, payload);
    return;
  }
  const client = requireSupabase();
  const {
    amount_includes_vat: amountIncludesVat,
    include_vat: includeVatPatch,
    vat_rate: vatRatePatch,
    ...rest
  } = payload;
  const update: Record<string, unknown> = { ...rest, updated_at: new Date().toISOString() };
  if (includeVatPatch !== undefined || amountIncludesVat !== undefined) {
    Object.assign(
      update,
      leaseVatColumns({
        include_vat: includeVatPatch,
        vat_rate: vatRatePatch ?? undefined,
        amount_includes_vat: amountIncludesVat,
      }),
    );
  } else if (vatRatePatch !== undefined) {
    update.vat_rate = vatRatePatch;
  }
  let query = client.from('leases').update(update).eq('id', id);
  if (expectedUpdatedAt) query = query.eq('updated_at', expectedUpdatedAt);
  const { data, error } = await query.select('id').maybeSingle();
  throwIfError(error);
  if (!data) throw new ServiceError('החוזה לא עודכן. רעננו את הנתונים ובדקו את הרשאות העריכה.');
}

/** Deactivate lease and free the unit (partial move-out / cancel one unit). */
export async function endActiveLease(leaseId: string, unitId?: string, expectedUpdatedAt?: string): Promise<void> {
  const lease = await fetchLeaseById(leaseId);
  if (!lease?.is_active || lease.unit_id !== unitId || (expectedUpdatedAt && lease.updated_at !== expectedUpdatedAt)) {
    throw new ServiceError('החוזה השתנה. רעננו לפני סיום החוזה.');
  }
  await updateLease(leaseId, { is_active: false }, lease.updated_at);
  if (unitId) await releaseLeaseUnit(lease, unitId);
}

// A lease edit must never deactivate other leases on the same unit.
async function releaseLeaseUnit(lease: Lease, unitId: string): Promise<void> {
  if (isDemoMode()) {
    await updateUnit(unitId, { unit_status: 'available', tenant_id: null });
    return;
  }
  const client = requireSupabase();
  const { data: remaining, error } = await client.from('leases').select('id')
    .eq('unit_id', unitId).eq('is_active', true).limit(1);
  throwIfError(error);
  if (remaining?.length) throw new ServiceError('קיים חוזה פעיל נוסף. היחידה לא שוחררה.');
  const { data, error: updateError } = await client.from('property_units')
    .update({ tenant_id: null, unit_status: 'available', updated_at: new Date().toISOString() })
    .eq('id', unitId).eq('property_id', lease.property_id).eq('tenant_id', lease.tenant_id)
    .select('id').maybeSingle();
  throwIfError(updateError);
  if (!data) throw new ServiceError('שיוך היחידה השתנה. רעננו את הנתונים.');
}

/** Move an active lease to another unit within the same property. */
export async function reassignLeaseUnit(leaseId: string, newUnitId: string, expectedUpdatedAt?: string): Promise<void> {
  const lease = await fetchLeaseById(leaseId);
  if (!lease?.is_active || (expectedUpdatedAt && lease.updated_at !== expectedUpdatedAt)) {
    throw new ServiceError('החוזה השתנה. רעננו לפני החלפת היחידה.');
  }
  const oldUnitId = lease.unit_id;
  if (oldUnitId === newUnitId) return;

  await checkUnitForLease({ ...lease, unit_id: newUnitId }, lease.id);
  await updateLease(leaseId, { unit_id: newUnitId }, lease.updated_at);

  if (oldUnitId) {
    await releaseLeaseUnit(lease, oldUnitId);
  }

  await updateUnit(newUnitId, {
    unit_status: 'occupied',
    tenant_id: lease.tenant_id,
    monthly_rent: lease.monthly_rent,
  });
}
