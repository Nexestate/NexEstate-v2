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
import { requireSupabase, throwIfError } from './serviceHelpers';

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
  'id, tenant_id, lease_id, property_id, unit_id, category, description, amount, frequency, due_date, period_start, vat_applicable, vat_rate, amount_basis, payee_type, status, paid_amount, remaining_amount';
const RECEIPT_COLS =
  'id, tenant_id, lease_id, method, amount, received_at, reference, notes, receipt_type, status, void_reason, allocated_amount, unallocated_amount';

const num = (v: unknown) => Number(v ?? 0);

export async function fetchTenantLedger(tenantId: string): Promise<{
  charges: FinanceCharge[];
  receipts: FinanceReceipt[];
  balance: FinanceTenantBalance | null;
  checks: FinanceCheck[];
}> {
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
  throwIfError(ch.error);
  throwIfError(rc.error);
  throwIfError(bal.error);
  throwIfError(chk.error);
  return {
    charges: (ch.data ?? []).map((c) => ({ ...c, amount: num(c.amount), paid_amount: num(c.paid_amount), remaining_amount: num(c.remaining_amount) })) as FinanceCharge[],
    receipts: (rc.data ?? []).map((r) => ({
      ...r,
      amount: num(r.amount),
      allocated_amount: num(r.allocated_amount),
      unallocated_amount: num(r.unallocated_amount),
    })) as FinanceReceipt[],
    balance: bal.data
      ? {
          tenant_id: bal.data.tenant_id,
          charged_due: num(bal.data.charged_due),
          debt_amount: num(bal.data.debt_amount),
          upcoming_amount: num(bal.data.upcoming_amount),
          credit_amount: num(bal.data.credit_amount),
          deposits_held: num(bal.data.deposits_held),
          open_charges: num(bal.data.open_charges),
        }
      : null,
    checks: (chk.data ?? []).map((c) => ({ ...c, amount: num(c.amount) })) as FinanceCheck[],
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
  const { error } = await requireSupabase().rpc('finance_allocate_receipt', {
    p_receipt_id: receiptId,
    p_allocations: allocations,
  });
  throwIfError(error);
}

export async function voidReceipt(receiptId: string, reason: string): Promise<void> {
  const { error } = await requireSupabase().rpc('finance_void_receipt', { p_receipt_id: receiptId, p_reason: reason });
  throwIfError(error);
}

export async function updateLeaseRentAmountBasis(
  leaseId: string,
  basis: 'net' | 'gross' | 'unknown',
): Promise<void> {
  const { error } = await requireSupabase()
    .from('leases')
    .update({ monthly_rent_amount_basis: basis })
    .eq('id', leaseId);
  throwIfError(error);
}

export async function generateRentCharges(leaseId: string, from: string, to: string): Promise<number> {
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
  const today = new Date().toISOString().slice(0, 10);
  const patch: Record<string, unknown> = { status };
  if (status === 'deposited') patch.deposited_date = today;
  if (status === 'cleared') patch.cleared_date = today;
  const { error } = await requireSupabase().from('checks').update(patch).eq('id', checkId);
  throwIfError(error);
}
