import type {
  AllocationLine,
  FinanceChargeCategory,
  FinanceChargeFrequency,
  FinanceChargeStatus,
  FinanceCheckStatus,
  FinancePayeeType,
  FinancePaymentMethod,
  FinanceReceiptStatus,
  FinanceReceiptType,
} from '../finance/ledger';
import { isFinanceLedgerEnabled } from '../productCapabilities';
import { requireSupabase, ServiceError, throwIfError } from './serviceHelpers';

function assertFinanceLedgerWritesEnabled(): void {
  if (!isFinanceLedgerEnabled()) {
    throw new ServiceError(
      'כתיבת כרטסת פיננסית כבויה עד אישור נפרד. הצפייה ביתרות נשארת זמינה.',
      'FINANCE_LEDGER_WRITES_DISABLED',
    );
  }
}

export type FinanceLedgerPart = 'charges' | 'receipts' | 'balance' | 'checks';

export type FinancePartError = { part: FinanceLedgerPart; message: string; code?: string };

function partError(part: FinanceLedgerPart, error: { message: string; code?: string } | null): FinancePartError | null {
  if (!error) return null;
  return { part, message: error.message, code: error.code };
}

export type FinanceCharge = {
  id: string;
  tenant_id: string | null;
  lease_id: string | null;
  property_id: string | null;
  unit_id: string | null;
  category: FinanceChargeCategory;
  description: string;
  amount: number;
  frequency: FinanceChargeFrequency;
  due_date: string;
  period_start: string | null;
  vat_applicable: boolean;
  vat_rate: number | null;
  amount_basis: 'net' | 'gross';
  payee_type: FinancePayeeType;
  status: FinanceChargeStatus;
  paid_amount: number;
  remaining_amount: number;
  metadata?: Record<string, unknown> | null;
};

export type FinanceReceipt = {
  id: string;
  tenant_id: string | null;
  lease_id: string | null;
  method: FinancePaymentMethod;
  amount: number;
  received_at: string;
  reference: string | null;
  notes: string | null;
  receipt_type: FinanceReceiptType;
  status: FinanceReceiptStatus;
  void_reason: string | null;
  allocated_amount: number;
  unallocated_amount: number;
};

export type FinanceTenantBalance = {
  tenant_id: string;
  charged_due: number;
  debt_amount: number;
  upcoming_amount: number;
  credit_amount: number;
  deposits_held: number;
  open_charges: number;
};

export type FinanceCheck = {
  id: string;
  check_number: string;
  amount: number;
  due_date: string;
  bank_name: string | null;
  status: FinanceCheckStatus;
};

const CHARGE_COLS =
  'id, tenant_id, lease_id, property_id, unit_id, category, description, amount, frequency, due_date, period_start, vat_applicable, vat_rate, amount_basis, payee_type, status, paid_amount, remaining_amount, metadata';
const RECEIPT_COLS =
  'id, tenant_id, lease_id, method, amount, received_at, reference, notes, receipt_type, status, void_reason, allocated_amount, unallocated_amount';

const num = (v: unknown) => Number(v ?? 0);

export type TenantLedgerResult = {
  charges: FinanceCharge[];
  receipts: FinanceReceipt[];
  balance: FinanceTenantBalance | null;
  checks: FinanceCheck[];
  errors: FinancePartError[];
};

export async function fetchTenantLedger(tenantId: string): Promise<TenantLedgerResult> {
  const client = requireSupabase();
  const [ch, rc, bal, chk] = await Promise.all([
    client.from('finance_charge_balances').select(CHARGE_COLS).eq('tenant_id', tenantId).neq('status', 'void').order('due_date'),
    client.from('finance_receipt_balances').select(RECEIPT_COLS).eq('tenant_id', tenantId).order('received_at', { ascending: false }),
    client.from('finance_tenant_balances').select('*').eq('tenant_id', tenantId).maybeSingle(),
    client
      .from('checks')
      .select('id, check_number, amount, due_date, bank_name, status')
      .eq('tenant_id', tenantId)
      .order('due_date'),
  ]);
  const errors = [
    partError('charges', ch.error),
    partError('receipts', rc.error),
    partError('balance', bal.error),
    partError('checks', chk.error),
  ].filter((e): e is FinancePartError => e !== null);

  if (errors.length === 4) {
    const first = errors[0]!;
    throw new ServiceError(first.message, first.code ?? 'FINANCE_LEDGER_ALL_FAILED');
  }

  return {
    charges: ch.error
      ? []
      : ((ch.data ?? []).map((c) => ({
          ...c,
          amount: num(c.amount),
          paid_amount: num(c.paid_amount),
          remaining_amount: num(c.remaining_amount),
        })) as FinanceCharge[]),
    receipts: rc.error
      ? []
      : ((rc.data ?? []).map((r) => ({
          ...r,
          amount: num(r.amount),
          allocated_amount: num(r.allocated_amount),
          unallocated_amount: num(r.unallocated_amount),
        })) as FinanceReceipt[]),
    balance:
      bal.error || !bal.data
        ? null
        : {
            tenant_id: bal.data.tenant_id,
            charged_due: num(bal.data.charged_due),
            debt_amount: num(bal.data.debt_amount),
            upcoming_amount: num(bal.data.upcoming_amount),
            credit_amount: num(bal.data.credit_amount),
            deposits_held: num(bal.data.deposits_held),
            open_charges: num(bal.data.open_charges),
          },
    checks: chk.error ? [] : ((chk.data ?? []).map((c) => ({ ...c, amount: num(c.amount) })) as FinanceCheck[]),
    errors,
  };
}

export type NewChargeInput = {
  managerId: string;
  tenantId: string;
  leaseId?: string | null;
  propertyId?: string | null;
  unitId?: string | null;
  category: FinanceChargeCategory;
  description: string;
  amount: number;
  frequency: FinanceChargeFrequency;
  dueDate: string;
  vatRate?: number | null;
  amountBasis: 'net' | 'gross';
  payeeType: FinancePayeeType;
};

export async function createCharge(input: NewChargeInput): Promise<string> {
  assertFinanceLedgerWritesEnabled();
  const client = requireSupabase();
  const { data, error } = await client
    .from('billing_charges')
    .insert({
      manager_id: input.managerId,
      tenant_id: input.tenantId,
      lease_id: input.leaseId ?? null,
      property_id: input.propertyId ?? null,
      unit_id: input.unitId ?? null,
      category: input.category,
      description: input.description.trim(),
      amount: input.amount,
      frequency: input.frequency,
      due_date: input.dueDate,
      vat_applicable: !!input.vatRate,
      vat_rate: input.vatRate || null,
      amount_basis: input.amountBasis,
      payee_type: input.payeeType,
    })
    .select('id')
    .single();
  throwIfError(error);
  return data!.id as string;
}

export async function voidCharge(chargeId: string): Promise<void> {
  assertFinanceLedgerWritesEnabled();
  const { error } = await requireSupabase().from('billing_charges').update({ status: 'void' }).eq('id', chargeId);
  throwIfError(error);
}

export type RecordReceiptInput = {
  idempotencyKey: string;
  tenantId: string;
  leaseId?: string | null;
  method: FinancePaymentMethod;
  amount: number;
  receivedAt: string;
  reference?: string;
  notes?: string;
  receiptType: FinanceReceiptType;
  allocations: AllocationLine[];
};

export async function recordReceipt(input: RecordReceiptInput): Promise<string> {
  assertFinanceLedgerWritesEnabled();
  const { data, error } = await requireSupabase().rpc('finance_record_receipt', {
    p_idempotency_key: input.idempotencyKey,
    p_tenant_id: input.tenantId,
    p_lease_id: input.leaseId ?? null,
    p_method: input.method,
    p_amount: input.amount,
    p_received_at: input.receivedAt,
    p_reference: input.reference ?? null,
    p_notes: input.notes ?? null,
    p_receipt_type: input.receiptType,
    p_allocations: input.receiptType === 'payment' ? input.allocations : [],
  });
  throwIfError(error);
  return data as string;
}

export async function allocateReceipt(receiptId: string, allocations: AllocationLine[]): Promise<void> {
  assertFinanceLedgerWritesEnabled();
  const { error } = await requireSupabase().rpc('finance_allocate_receipt', {
    p_receipt_id: receiptId,
    p_allocations: allocations,
  });
  throwIfError(error);
}

export async function voidReceipt(receiptId: string, reason: string): Promise<void> {
  assertFinanceLedgerWritesEnabled();
  const { error } = await requireSupabase().rpc('finance_void_receipt', { p_receipt_id: receiptId, p_reason: reason });
  throwIfError(error);
}

export async function updateLeaseRentAmountBasis(
  leaseId: string,
  basis: 'net' | 'gross' | 'unknown',
): Promise<void> {
  assertFinanceLedgerWritesEnabled();
  const { error } = await requireSupabase()
    .from('leases')
    .update({ monthly_rent_amount_basis: basis })
    .eq('id', leaseId);
  throwIfError(error);
}

export async function generateRentCharges(leaseId: string, from: string, to: string): Promise<number> {
  assertFinanceLedgerWritesEnabled();
  const { data, error } = await requireSupabase().rpc('finance_generate_rent_charges', {
    p_lease_id: leaseId,
    p_from: from,
    p_to: to,
  });
  throwIfError(error);
  return Number(data ?? 0);
}

export type NewCheckInput = {
  managerId: string;
  tenantId: string;
  leaseId?: string | null;
  checkNumber: string;
  amount: number;
  dueDate: string;
  bankName?: string;
};

export async function createCheck(input: NewCheckInput): Promise<void> {
  assertFinanceLedgerWritesEnabled();
  const { error } = await requireSupabase().from('checks').insert({
    manager_id: input.managerId,
    tenant_id: input.tenantId,
    lease_id: input.leaseId ?? null,
    check_number: input.checkNumber.trim(),
    amount: input.amount,
    due_date: input.dueDate,
    bank_name: input.bankName?.trim() || null,
    received_date: new Date().toISOString().slice(0, 10),
  });
  throwIfError(error);
}

export async function updateCheckStatus(checkId: string, status: FinanceCheckStatus): Promise<void> {
  assertFinanceLedgerWritesEnabled();
  const today = new Date().toISOString().slice(0, 10);
  const patch: Record<string, unknown> = { status };
  if (status === 'deposited') patch.deposited_date = today;
  if (status === 'cleared') patch.cleared_date = today;
  const { error } = await requireSupabase().from('checks').update(patch).eq('id', checkId);
  throwIfError(error);
}

export type ChargeCatalogItem = {
  id: string;
  category: FinanceChargeCategory;
  label: string;
  default_amount: number | null;
  default_frequency: FinanceChargeFrequency;
  vat_applicable: boolean;
  vat_rate: number | null;
  amount_basis: 'net' | 'gross';
  is_active: boolean;
};

export async function fetchChargeCatalog(managerId: string): Promise<ChargeCatalogItem[]> {
  const { data, error } = await requireSupabase()
    .from('charge_catalog_items')
    .select('id, category, label, default_amount, default_frequency, vat_applicable, vat_rate, amount_basis, is_active')
    .eq('manager_id', managerId)
    .eq('is_active', true)
    .order('label');
  throwIfError(error);
  return (data ?? []).map((r) => ({
    ...r,
    default_amount: r.default_amount != null ? num(r.default_amount) : null,
    vat_rate: r.vat_rate != null ? num(r.vat_rate) : null,
  })) as ChargeCatalogItem[];
}

export type NewCatalogItemInput = {
  managerId: string;
  category: FinanceChargeCategory;
  label: string;
  defaultAmount?: number | null;
  defaultFrequency: FinanceChargeFrequency;
  vatRate?: number | null;
  amountBasis: 'net' | 'gross';
};

export async function createCatalogItem(input: NewCatalogItemInput): Promise<string> {
  assertFinanceLedgerWritesEnabled();
  const { data, error } = await requireSupabase()
    .from('charge_catalog_items')
    .insert({
      manager_id: input.managerId,
      category: input.category,
      label: input.label.trim(),
      default_amount: input.defaultAmount ?? null,
      default_frequency: input.defaultFrequency,
      vat_applicable: !!input.vatRate,
      vat_rate: input.vatRate || null,
      amount_basis: input.amountBasis,
    })
    .select('id')
    .single();
  throwIfError(error);
  return data!.id as string;
}

export async function deactivateCatalogItem(id: string): Promise<void> {
  assertFinanceLedgerWritesEnabled();
  const { error } = await requireSupabase().from('charge_catalog_items').update({ is_active: false }).eq('id', id);
  throwIfError(error);
}

export type PaymentInstrument = {
  id: string;
  tenant_id: string | null;
  lease_id: string | null;
  kind: FinancePaymentMethod;
  label: string | null;
  is_default: boolean;
};

export async function fetchPaymentInstruments(tenantId: string): Promise<PaymentInstrument[]> {
  const { data, error } = await requireSupabase()
    .from('payment_instruments')
    .select('id, tenant_id, lease_id, kind, label, is_default')
    .eq('tenant_id', tenantId)
    .order('created_at', { ascending: false });
  throwIfError(error);
  return (data ?? []) as PaymentInstrument[];
}

export async function createPaymentInstrument(input: {
  managerId: string;
  tenantId: string;
  leaseId?: string | null;
  kind: FinancePaymentMethod;
  label?: string;
  isDefault?: boolean;
}): Promise<void> {
  assertFinanceLedgerWritesEnabled();
  const client = requireSupabase();
  if (input.isDefault) {
    await client.from('payment_instruments').update({ is_default: false }).eq('tenant_id', input.tenantId);
  }
  const { error } = await client.from('payment_instruments').insert({
    manager_id: input.managerId,
    tenant_id: input.tenantId,
    lease_id: input.leaseId ?? null,
    kind: input.kind,
    label: input.label?.trim() || null,
    is_default: input.isDefault ?? false,
    metadata: {},
  });
  throwIfError(error);
}

export type StandingOrder = {
  id: string;
  kind: FinancePaymentMethod;
  provider_slug: string | null;
  amount: number | null;
  frequency: FinanceChargeFrequency;
  billing_day: number | null;
  start_date: string | null;
  end_date: string | null;
  status: 'documented' | 'active_integration' | 'paused' | 'cancelled' | 'failed';
  last_charge_at: string | null;
};

const SO_STATUSES = ['documented', 'active_integration', 'paused', 'cancelled', 'failed'] as const;

export async function fetchStandingOrders(tenantId: string): Promise<StandingOrder[]> {
  const { data, error } = await requireSupabase()
    .from('standing_orders')
    .select('id, kind, provider_slug, amount, frequency, billing_day, start_date, end_date, status, last_charge_at')
    .eq('tenant_id', tenantId)
    .order('created_at', { ascending: false });
  throwIfError(error);
  return (data ?? []).map((r) => ({ ...r, amount: r.amount != null ? num(r.amount) : null })) as StandingOrder[];
}

export async function createStandingOrder(input: {
  managerId: string;
  tenantId: string;
  leaseId?: string | null;
  kind: 'bank_standing_order' | 'card_standing_order';
  amount?: number | null;
  frequency: FinanceChargeFrequency;
  billingDay?: number | null;
  startDate?: string | null;
  endDate?: string | null;
  reference?: string;
}): Promise<void> {
  assertFinanceLedgerWritesEnabled();
  const { error } = await requireSupabase().from('standing_orders').insert({
    manager_id: input.managerId,
    tenant_id: input.tenantId,
    lease_id: input.leaseId ?? null,
    kind: input.kind,
    amount: input.amount ?? null,
    frequency: input.frequency,
    billing_day: input.billingDay ?? null,
    start_date: input.startDate ?? null,
    end_date: input.endDate ?? null,
    status: 'documented',
    provider_slug: null,
  });
  throwIfError(error);
}

export async function updateStandingOrderStatus(
  id: string,
  status: (typeof SO_STATUSES)[number],
): Promise<void> {
  assertFinanceLedgerWritesEnabled();
  const patch: Record<string, unknown> = { status };
  if (status === 'cancelled' || status === 'failed') patch.end_date = new Date().toISOString().slice(0, 10);
  const { error } = await requireSupabase().from('standing_orders').update(patch).eq('id', id);
  throwIfError(error);
}

export type PropertyFinanceSnapshot = {
  property_id: string;
  debt_due: number;
  outstanding: number;
  open_charges: number;
  charges: FinanceCharge[];
  receipts: FinanceReceipt[];
  checks: FinanceCheck[];
  standingOrders: StandingOrder[];
  unitLabels: Record<string, string>;
  tenantLabels: Record<string, string>;
  currentTenantIds: string[];
};

function tenantDisplayName(row: { full_name?: string | null; company_name?: string | null; first_name?: string | null; last_name?: string | null }): string {
  return row.full_name?.trim() || row.company_name?.trim() || [row.first_name, row.last_name].filter(Boolean).join(' ').trim() || 'שוכר';
}

function unitDisplayLabel(row: { unit_number?: string | null; name?: string | null }): string {
  return row.unit_number?.trim() || row.name?.trim() || 'יחידה';
}

async function fetchPropertyFinanceCatalog(propertyId: string): Promise<{
  unitLabels: Record<string, string>;
  tenantLabels: Record<string, string>;
  currentTenantIds: string[];
  tenantIds: string[];
}> {
  const client = requireSupabase();
  const [units, tenants, leases] = await Promise.all([
    client.from('property_units').select('id, unit_number, name').eq('property_id', propertyId),
    client.from('tenants').select('id, full_name, company_name, first_name, last_name').eq('property_id', propertyId),
    client.from('leases').select('tenant_id, is_active').eq('property_id', propertyId),
  ]);
  throwIfError(units.error);
  throwIfError(tenants.error);
  throwIfError(leases.error);
  const unitLabels: Record<string, string> = {};
  for (const row of units.data ?? []) unitLabels[row.id] = unitDisplayLabel(row);
  const tenantLabels: Record<string, string> = {};
  const tenantIds: string[] = [];
  for (const row of tenants.data ?? []) {
    tenantLabels[row.id] = tenantDisplayName(row);
    tenantIds.push(row.id);
  }
  const currentTenantIds = [
    ...new Set((leases.data ?? []).filter((row) => row.is_active && row.tenant_id).map((row) => row.tenant_id as string)),
  ];
  return { unitLabels, tenantLabels, currentTenantIds, tenantIds };
}

export async function fetchPropertyLedger(propertyId: string): Promise<PropertyFinanceSnapshot> {
  const client = requireSupabase();
  const { data: bal, error: balErr } = await client
    .from('finance_property_balances')
    .select('*')
    .eq('property_id', propertyId)
    .maybeSingle();
  throwIfError(balErr);
  const { data: chargeRows, error: chErr } = await client
    .from('finance_charge_balances')
    .select(CHARGE_COLS)
    .eq('property_id', propertyId)
    .neq('status', 'void')
    .order('due_date');
  throwIfError(chErr);
  const charges = (chargeRows ?? []) as Record<string, unknown>[];
  const catalog = await fetchPropertyFinanceCatalog(propertyId);
  const tenantIds = [...new Set([...catalog.tenantIds, ...charges.map((c) => c.tenant_id).filter(Boolean)])] as string[];
  let receipts: FinanceReceipt[] = [];
  let checks: FinanceCheck[] = [];
  let standingOrders: StandingOrder[] = [];
  if (tenantIds.length) {
    const [r2, c2, s2] = await Promise.all([
      client.from('finance_receipt_balances').select(RECEIPT_COLS).in('tenant_id', tenantIds).order('received_at', { ascending: false }),
      client.from('checks').select('id, check_number, amount, due_date, bank_name, status').in('tenant_id', tenantIds),
      client
        .from('standing_orders')
        .select('id, kind, provider_slug, amount, frequency, billing_day, start_date, end_date, status, last_charge_at')
        .in('tenant_id', tenantIds),
    ]);
    throwIfError(r2.error);
    throwIfError(c2.error);
    throwIfError(s2.error);
    receipts = (r2.data ?? []).map((r) => ({
      ...r,
      amount: num(r.amount),
      allocated_amount: num(r.allocated_amount),
      unallocated_amount: num(r.unallocated_amount),
    })) as FinanceReceipt[];
    checks = (c2.data ?? []).map((c) => ({ ...c, amount: num(c.amount) })) as FinanceCheck[];
    standingOrders = (s2.data ?? []).map((r) => ({ ...r, amount: r.amount != null ? num(r.amount) : null })) as StandingOrder[];
  }
  const mappedCharges = charges.map((c) => ({
    ...c,
    amount: num(c.amount),
    paid_amount: num(c.paid_amount),
    remaining_amount: num(c.remaining_amount),
  })) as FinanceCharge[];
  return {
    property_id: propertyId,
    debt_due: num(bal?.debt_due),
    outstanding: num(bal?.outstanding),
    open_charges: num(bal?.open_charges),
    charges: mappedCharges,
    receipts,
    checks,
    standingOrders,
    unitLabels: catalog.unitLabels,
    tenantLabels: catalog.tenantLabels,
    currentTenantIds: catalog.currentTenantIds,
  };
}

export type UnitFinanceSnapshot = {
  unit_id: string;
  charges: FinanceCharge[];
  receipts: FinanceReceipt[];
  unitLabel: string;
  tenantLabels: Record<string, string>;
};

export async function fetchUnitLedger(unitId: string): Promise<UnitFinanceSnapshot> {
  const client = requireSupabase();
  const [{ data: unit, error: unitErr }, { data: chargeRows, error: chErr }, { data: leases, error: leaseErr }] = await Promise.all([
    client.from('property_units').select('id, unit_number, name, property_id').eq('id', unitId).maybeSingle(),
    client.from('finance_charge_balances').select(CHARGE_COLS).eq('unit_id', unitId).neq('status', 'void').order('due_date'),
    client.from('leases').select('id, tenant_id').eq('unit_id', unitId),
  ]);
  throwIfError(unitErr);
  throwIfError(chErr);
  throwIfError(leaseErr);
  const charges = ((chargeRows ?? []) as Record<string, unknown>[]).map((c) => ({
    ...c,
    amount: num(c.amount),
    paid_amount: num(c.paid_amount),
    remaining_amount: num(c.remaining_amount),
  })) as FinanceCharge[];
  const tenantIds = [...new Set([...(leases ?? []).map((row) => row.tenant_id), ...charges.map((c) => c.tenant_id)].filter(Boolean))] as string[];
  const leaseIds = [...new Set([...(leases ?? []).map((row) => row.id), ...charges.map((c) => c.lease_id)].filter(Boolean))] as string[];
  let receipts: FinanceReceipt[] = [];
  const tenantLabels: Record<string, string> = {};
  if (tenantIds.length) {
    const [tenantRows, receiptRows] = await Promise.all([
      client.from('tenants').select('id, full_name, company_name, first_name, last_name').in('id', tenantIds),
      leaseIds.length
        ? client.from('finance_receipt_balances').select(RECEIPT_COLS).in('lease_id', leaseIds).order('received_at', { ascending: false })
        : client.from('finance_receipt_balances').select(RECEIPT_COLS).in('tenant_id', tenantIds).order('received_at', { ascending: false }),
    ]);
    throwIfError(tenantRows.error);
    throwIfError(receiptRows.error);
    for (const row of tenantRows.data ?? []) tenantLabels[row.id] = tenantDisplayName(row);
    receipts = (receiptRows.data ?? []).map((r) => ({
      ...r,
      amount: num(r.amount),
      allocated_amount: num(r.allocated_amount),
      unallocated_amount: num(r.unallocated_amount),
    })) as FinanceReceipt[];
  }
  return {
    unit_id: unitId,
    charges,
    receipts,
    unitLabel: unit ? unitDisplayLabel(unit) : 'יחידה',
    tenantLabels,
  };
}

export type FinancialAuditRow = {
  id: string;
  entity_type: string;
  entity_id: string;
  action: string;
  created_at: string;
};

export async function fetchFinancialAuditLog(entityIds: string[]): Promise<FinancialAuditRow[]> {
  if (entityIds.length === 0) return [];
  const { data, error } = await requireSupabase()
    .from('financial_audit_log')
    .select('id, entity_type, entity_id, action, created_at')
    .in('entity_id', entityIds)
    .order('created_at', { ascending: false })
    .limit(40);
  throwIfError(error);
  return (data ?? []) as FinancialAuditRow[];
}

export async function createChargeFromCatalog(input: NewChargeInput & { catalogItemId: string }): Promise<string> {
  assertFinanceLedgerWritesEnabled();
  const client = requireSupabase();
  const { data: cat, error: cErr } = await client
    .from('charge_catalog_items')
    .select('id, default_amount, vat_applicable, vat_rate, amount_basis, category, label, default_frequency')
    .eq('id', input.catalogItemId)
    .single();
  throwIfError(cErr);
  if (!cat) throw new Error('פריט קטלוג לא נמצא');
  const amount = input.amount ?? num(cat.default_amount);
  const { data, error } = await client
    .from('billing_charges')
    .insert({
      manager_id: input.managerId,
      tenant_id: input.tenantId,
      lease_id: input.leaseId ?? null,
      property_id: input.propertyId ?? null,
      unit_id: input.unitId ?? null,
      catalog_item_id: input.catalogItemId,
      category: input.category || cat.category,
      description: input.description.trim() || cat.label,
      amount,
      frequency: input.frequency || cat.default_frequency,
      due_date: input.dueDate,
      vat_applicable: input.vatRate != null ? !!input.vatRate : cat.vat_applicable,
      vat_rate: input.vatRate ?? cat.vat_rate,
      amount_basis: input.amountBasis || cat.amount_basis,
      payee_type: input.payeeType,
    })
    .select('id')
    .single();
  throwIfError(error);
  return data!.id as string;
}

export type FinanceMeterKind = 'electricity' | 'water' | 'gas';
export type FinanceMeterReadingStatus = 'draft' | 'confirmed' | 'charged' | 'void';

export type PropertyMeter = {
  id: string;
  property_id: string;
  unit_id: string | null;
  kind: FinanceMeterKind;
  meter_number: string;
  label: string | null;
  is_shared: boolean;
  is_active: boolean;
};

export type MeterReading = {
  id: string;
  meter_id: string;
  previous_reading: number;
  current_reading: number;
  reading_date: string;
  consumption: number;
  tariff_per_unit: number | null;
  amount: number | null;
  status: FinanceMeterReadingStatus;
  charge_id: string | null;
  notes: string | null;
};

const METER_KIND_LABELS: Record<FinanceMeterKind, string> = {
  electricity: 'חשמל',
  water: 'מים',
  gas: 'גז',
};

export function meterKindLabel(kind: FinanceMeterKind) {
  return METER_KIND_LABELS[kind];
}

export async function fetchPropertyMeters(propertyId: string): Promise<PropertyMeter[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('property_meters')
    .select('id, property_id, unit_id, kind, meter_number, label, is_shared, is_active')
    .eq('property_id', propertyId)
    .eq('is_active', true)
    .order('kind');
  throwIfError(error);
  return (data ?? []) as PropertyMeter[];
}

export async function fetchMeterReadings(meterId: string): Promise<MeterReading[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('meter_readings')
    .select(
      'id, meter_id, previous_reading, current_reading, reading_date, consumption, tariff_per_unit, amount, status, charge_id, notes',
    )
    .eq('meter_id', meterId)
    .order('reading_date', { ascending: false })
    .limit(24);
  throwIfError(error);
  return (data ?? []).map((r) => ({
    ...r,
    previous_reading: num(r.previous_reading),
    current_reading: num(r.current_reading),
    consumption: num(r.consumption),
    tariff_per_unit: r.tariff_per_unit != null ? num(r.tariff_per_unit) : null,
    amount: r.amount != null ? num(r.amount) : null,
  })) as MeterReading[];
}

export async function createPropertyMeter(input: {
  managerId: string;
  propertyId: string;
  unitId?: string | null;
  kind: FinanceMeterKind;
  meterNumber: string;
  label?: string;
  isShared?: boolean;
}): Promise<string> {
  assertFinanceLedgerWritesEnabled();
  const client = requireSupabase();
  let unitId = input.unitId ?? null;
  if (!unitId && !input.isShared) {
    const { data: leases } = await client
      .from('leases')
      .select('unit_id')
      .eq('property_id', input.propertyId)
      .eq('is_active', true)
      .not('unit_id', 'is', null)
      .limit(1);
    unitId = leases?.[0]?.unit_id ?? null;
  }
  const { data, error } = await client
    .from('property_meters')
    .insert({
      manager_id: input.managerId,
      property_id: input.propertyId,
      unit_id: unitId,
      kind: input.kind,
      meter_number: input.meterNumber.trim(),
      label: input.label?.trim() || null,
      is_shared: input.isShared ?? false,
    })
    .select('id')
    .single();
  throwIfError(error);
  return data!.id as string;
}

export async function recordMeterReading(input: {
  managerId: string;
  meterId: string;
  previousReading: number;
  currentReading: number;
  readingDate: string;
  tariffPerUnit?: number | null;
  notes?: string;
}): Promise<string> {
  assertFinanceLedgerWritesEnabled();
  const client = requireSupabase();
  const consumption = input.currentReading - input.previousReading;
  const tariff = input.tariffPerUnit ?? null;
  const amount = tariff != null ? Math.round(consumption * tariff * 100) / 100 : null;
  const { data, error } = await client
    .from('meter_readings')
    .insert({
      manager_id: input.managerId,
      meter_id: input.meterId,
      previous_reading: input.previousReading,
      current_reading: input.currentReading,
      reading_date: input.readingDate,
      tariff_per_unit: tariff,
      amount,
      status: 'draft',
      notes: input.notes?.trim() || null,
    })
    .select('id')
    .single();
  throwIfError(error);
  return data!.id as string;
}

export async function confirmMeterReading(readingId: string): Promise<void> {
  assertFinanceLedgerWritesEnabled();
  const client = requireSupabase();
  const { error } = await client.from('meter_readings').update({ status: 'confirmed' }).eq('id', readingId).eq('status', 'draft');
  throwIfError(error);
}

export async function chargeMeterReading(readingId: string): Promise<string[]> {
  assertFinanceLedgerWritesEnabled();
  const { data, error } = await requireSupabase().rpc('finance_charge_meter_reading', { p_reading_id: readingId });
  throwIfError(error);
  return (data ?? []) as string[];
}

export async function setMeterTariff(input: {
  managerId: string;
  meterId: string;
  effectiveFrom: string;
  tariffPerUnit: number;
  notes?: string;
}): Promise<void> {
  assertFinanceLedgerWritesEnabled();
  const { error } = await requireSupabase().from('meter_tariffs').upsert(
    {
      manager_id: input.managerId,
      meter_id: input.meterId,
      effective_from: input.effectiveFrom,
      tariff_per_unit: input.tariffPerUnit,
      notes: input.notes?.trim() || null,
    },
    { onConflict: 'meter_id,effective_from' },
  );
  throwIfError(error);
}

export type MeterReadingAllocationLine = {
  tenantId: string;
  leaseId?: string | null;
  unitId?: string | null;
  sharePercent: number;
};

export async function saveMeterReadingAllocations(
  managerId: string,
  readingId: string,
  lines: MeterReadingAllocationLine[],
): Promise<void> {
  assertFinanceLedgerWritesEnabled();
  const client = requireSupabase();
  await client.from('meter_reading_allocations').delete().eq('reading_id', readingId);
  if (lines.length === 0) return;
  const { error } = await client.from('meter_reading_allocations').insert(
    lines.map((l) => ({
      manager_id: managerId,
      reading_id: readingId,
      tenant_id: l.tenantId,
      lease_id: l.leaseId ?? null,
      unit_id: l.unitId ?? null,
      share_percent: l.sharePercent,
    })),
  );
  throwIfError(error);
}

export async function generateAncillaryCharges(leaseId: string, month: string): Promise<number> {
  assertFinanceLedgerWritesEnabled();
  const { data, error } = await requireSupabase().rpc('finance_generate_ancillary_charges', {
    p_lease_id: leaseId,
    p_month: month,
  });
  throwIfError(error);
  return Number(data ?? 0);
}

export async function subscribeLeaseCatalog(input: {
  managerId: string;
  leaseId: string;
  catalogItemId: string;
  customAmount?: number | null;
  billingDay?: number;
}): Promise<void> {
  assertFinanceLedgerWritesEnabled();
  const { error } = await requireSupabase().from('lease_ancillary_subscriptions').upsert(
    {
      manager_id: input.managerId,
      lease_id: input.leaseId,
      catalog_item_id: input.catalogItemId,
      custom_amount: input.customAmount ?? null,
      billing_day: input.billingDay ?? 1,
      is_active: true,
    },
    { onConflict: 'lease_id,catalog_item_id' },
  );
  throwIfError(error);
}

/** Atomic renewal copy via RPC when draft 20261209233200 is applied; falls back to multi-step client inserts. */
export async function copyRenewalFinanceTerms(_managerId: string, fromLeaseId: string, toLeaseId: string): Promise<void> {
  assertFinanceLedgerWritesEnabled();
  const client = requireSupabase();
  const rpc = await client.rpc('finance_copy_renewal_terms', {
    p_from_lease_id: fromLeaseId,
    p_to_lease_id: toLeaseId,
  });
  if (!rpc.error) return;
  if (!String(rpc.error.message).includes('does not exist') && !String(rpc.error.message).includes('42883')) {
    throwIfError(rpc.error);
  }
  const { data: subs, error: sErr } = await client
    .from('lease_ancillary_subscriptions')
    .select('catalog_item_id, custom_amount, billing_day')
    .eq('lease_id', fromLeaseId)
    .eq('is_active', true);
  throwIfError(sErr);
  if (subs?.length) {
    const { error } = await client.from('lease_ancillary_subscriptions').upsert(
      subs.map((s) => ({
        manager_id: _managerId,
        lease_id: toLeaseId,
        catalog_item_id: s.catalog_item_id,
        custom_amount: s.custom_amount,
        billing_day: s.billing_day,
        is_active: true,
      })),
      { onConflict: 'lease_id,catalog_item_id' },
    );
    throwIfError(error);
  }
  const { data: prefs, error: pErr } = await client.from('lease_charge_payment_prefs').select('category, instrument_id, method').eq('lease_id', fromLeaseId);
  throwIfError(pErr);
  if (prefs?.length) {
    const { error } = await client.from('lease_charge_payment_prefs').upsert(
      prefs.map((p) => ({
        manager_id: _managerId,
        lease_id: toLeaseId,
        category: p.category,
        instrument_id: p.instrument_id,
        method: p.method,
      })),
      { onConflict: 'lease_id,category' },
    );
    throwIfError(error);
  }
  const { data: orders, error: oErr } = await client
    .from('standing_orders')
    .select('kind, amount, billing_day, instrument_id, notes')
    .eq('lease_id', fromLeaseId)
    .in('status', ['documented', 'paused']);
  throwIfError(oErr);
  if (orders?.length) {
    const { data: lease, error: lErr } = await client.from('leases').select('tenant_id').eq('id', toLeaseId).single();
    throwIfError(lErr);
    const { error } = await client.from('standing_orders').insert(
      orders.map((o) => ({
        manager_id: _managerId,
        tenant_id: lease!.tenant_id,
        lease_id: toLeaseId,
        kind: o.kind,
        amount: o.amount,
        billing_day: o.billing_day,
        instrument_id: o.instrument_id,
        notes: o.notes,
        status: 'documented' as const,
      })),
    );
    throwIfError(error);
  }
}

export type MeterTariff = {
  id: string;
  meter_id: string;
  effective_from: string;
  tariff_per_unit: number;
  notes: string | null;
};

export async function fetchMeterTariffs(meterId: string): Promise<MeterTariff[]> {
  const { data, error } = await requireSupabase()
    .from('meter_tariffs')
    .select('id, meter_id, effective_from, tariff_per_unit, notes')
    .eq('meter_id', meterId)
    .order('effective_from', { ascending: false });
  throwIfError(error);
  return (data ?? []).map((r) => ({ ...r, tariff_per_unit: num(r.tariff_per_unit) })) as MeterTariff[];
}

export type MeterReadingAllocation = {
  id: string;
  tenant_id: string;
  lease_id: string | null;
  unit_id: string | null;
  share_percent: number;
  unit_number: string;
  area_sqm: number | null;
};

export async function fetchPropertyMeterAllocationTargets(propertyId: string) {
  const client = requireSupabase();
  const { data: units, error: uErr } = await client
    .from('property_units')
    .select('id, unit_number, area_sqm')
    .eq('property_id', propertyId)
    .order('unit_number');
  throwIfError(uErr);
  const { data: leases, error: lErr } = await client
    .from('leases')
    .select('id, unit_id, tenant_id, tenants(full_name)')
    .eq('property_id', propertyId)
    .eq('is_active', true);
  throwIfError(lErr);
  const leaseByUnit = new Map((leases ?? []).map((l) => [l.unit_id as string, l]));
  return (units ?? [])
    .map((u) => {
      const lease = leaseByUnit.get(u.id);
      if (!lease?.tenant_id) return null;
      return {
        unitId: u.id,
        unitNumber: u.unit_number,
        areaSqm: u.area_sqm != null ? num(u.area_sqm) : null,
        tenantId: lease.tenant_id as string,
        leaseId: lease.id as string,
      };
    })
    .filter(Boolean) as Omit<import('../finance/meterAllocation').UnitAllocationRow, 'sharePercent'>[];
}

export async function fetchMeterReadingAllocations(readingId: string): Promise<MeterReadingAllocation[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('meter_reading_allocations')
    .select('id, tenant_id, lease_id, unit_id, share_percent')
    .eq('reading_id', readingId);
  throwIfError(error);
  const unitIds = [...new Set((data ?? []).map((r) => r.unit_id).filter(Boolean))] as string[];
  const units = new Map<string, { unit_number: string; area_sqm: number | null }>();
  if (unitIds.length) {
    const { data: rows, error: uErr } = await client.from('property_units').select('id, unit_number, area_sqm').in('id', unitIds);
    throwIfError(uErr);
    for (const u of rows ?? []) units.set(u.id, { unit_number: u.unit_number, area_sqm: u.area_sqm != null ? num(u.area_sqm) : null });
  }
  return (data ?? []).map((r) => {
    const pu = r.unit_id ? units.get(r.unit_id) : undefined;
    return {
      id: r.id,
      tenant_id: r.tenant_id,
      lease_id: r.lease_id,
      unit_id: r.unit_id,
      share_percent: num(r.share_percent),
      unit_number: pu?.unit_number ?? '—',
      area_sqm: pu?.area_sqm ?? null,
    };
  });
}
