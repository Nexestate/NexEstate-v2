import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_FINANCE_AUTOMATION_PREFS } from './financeAutomationPrefs';
import type { Lease, Payment } from '../../types/domain';

const loadPrefs = vi.fn(async (_userId: string) => ({ ...DEFAULT_FINANCE_AUTOMATION_PREFS }));
const fetchLeases = vi.fn(async (): Promise<Lease[]> => []);
const fetchPayments = vi.fn(async (): Promise<Payment[]> => []);
const createNotification = vi.fn(async (_input: unknown) => null);

vi.mock('../services/financeAutomationPrefsService', () => ({
  loadFinanceAutomationPrefs: (userId: string) => loadPrefs(userId),
}));

vi.mock('../services/leasesService', () => ({
  fetchLeases: () => fetchLeases(),
}));

vi.mock('../services/paymentsService', () => ({
  fetchPayments: () => fetchPayments(),
}));

vi.mock('../services/notificationsService', () => ({
  createNotification: (input: unknown) => createNotification(input),
}));

function isoDaysFromNow(days: number): string {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

describe('financeAutomationsEngine', () => {
  beforeEach(() => {
    loadPrefs.mockReset();
    loadPrefs.mockResolvedValue({ ...DEFAULT_FINANCE_AUTOMATION_PREFS });
    fetchLeases.mockReset();
    fetchPayments.mockReset();
    createNotification.mockReset();
    createNotification.mockResolvedValue(null);
    const store = new Map<string, string>();
    vi.stubGlobal('sessionStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
    });
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {},
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('dry-run returns payloads and action stubs without createNotification', async () => {
    fetchLeases.mockResolvedValue([
      {
        id: 'lease-1',
        property_id: 'p1',
        tenant_id: 't1',
        tenant_name: 'ישראל ישראלי',
        property_title: 'דירה בתל אביב',
        start_date: '2025-01-01',
        end_date: isoDaysFromNow(10),
        monthly_rent: 5000,
        is_active: true,
      },
    ]);
    fetchPayments.mockResolvedValue([
      {
        id: 'pay-1',
        tenant_name: 'ישראל ישראלי',
        property_title: 'דירה בתל אביב',
        unit_number: '1',
        amount: 5000,
        due_date: '2025-11-01',
        status: 'overdue',
      },
    ]);

    const { runFinanceAutomationsScan } = await import('./financeAutomationsEngine');
    const result = await runFinanceAutomationsScan({
      recipientUserId: 'user-1',
      leaseEndingWithinDays: 30,
      debtEscalationMinDays: 0,
    });

    expect(result.dryRun).toBe(true);
    expect(result.payloads.length).toBeGreaterThanOrEqual(2);
    expect(result.approvedActionStubs.length).toBeGreaterThanOrEqual(2);
    expect(result.delivered).toHaveLength(0);
    expect(createNotification).not.toHaveBeenCalled();
  });

  it('respects disabled automation toggles', async () => {
    loadPrefs.mockResolvedValue({
      ...DEFAULT_FINANCE_AUTOMATION_PREFS,
      overdue_payment_alerts: false,
      lease_ending_alerts: false,
      debt_escalation_alerts: false,
    });
    fetchLeases.mockResolvedValue([
      {
        id: 'lease-1',
        property_id: 'p1',
        tenant_id: 't1',
        tenant_name: 'א',
        start_date: '2025-01-01',
        end_date: isoDaysFromNow(3),
        monthly_rent: 1,
        is_active: true,
      },
    ]);
    fetchPayments.mockResolvedValue([
      {
        id: 'pay-1',
        tenant_name: 'א',
        property_title: 'נכס',
        unit_number: '1',
        amount: 1,
        due_date: '2025-01-01',
        status: 'overdue',
      },
    ]);

    const { runFinanceAutomationsScan } = await import('./financeAutomationsEngine');
    const result = await runFinanceAutomationsScan({ recipientUserId: 'user-1', debtEscalationMinDays: 0 });
    expect(result.payloads).toHaveLength(0);
  });

  it('creates in-app notifications when dryRun is false', async () => {
    fetchLeases.mockResolvedValue([
      {
        id: 'lease-aa',
        property_id: 'p1',
        tenant_id: 't1',
        tenant_name: 'ב',
        property_title: 'נכס',
        start_date: '2025-01-01',
        end_date: isoDaysFromNow(7),
        monthly_rent: 2000,
        is_active: true,
      },
    ]);
    fetchPayments.mockResolvedValue([]);

    const { runFinanceAutomationsScan } = await import('./financeAutomationsEngine');
    await runFinanceAutomationsScan({
      recipientUserId: 'user-1',
      dryRun: false,
      leaseEndingWithinDays: 14,
    });

    expect(createNotification).toHaveBeenCalledTimes(1);
    const firstCall = createNotification.mock.calls[0] as unknown as [{ userId: string; type: string }];
    expect(firstCall[0]).toMatchObject({
      userId: 'user-1',
      type: 'lease',
    });
  });
});