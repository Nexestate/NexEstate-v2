import { Receipt } from 'lucide-react';
import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { BrokerWorkspaceShell } from '../../components/broker/BrokerWorkspaceShell';
import { GlobalPortfolioBanner } from '../../components/broker/GlobalPortfolioBanner';
import { Button } from '../../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input } from '../../components/ui/Input';
import { useAuth } from '../../contexts/AuthContext';
import { useSetPageHeader } from '../../contexts/PageHeaderContext';
import { useAsyncData } from '../../hooks/useAsyncData';
import { formatBusinessDate } from '../../lib/datetimeIl';
import {
  cancelOperatingExpense,
  createOperatingExpense,
  fetchOperatingExpenses,
  markOperatingExpensePaid,
  sumOperatingExpenses,
} from '../../lib/finance/operatingExpensesService';
import { fetchAccessiblePropertyIds, fetchProperties } from '../../lib/services';
import { fetchVendorsForSession } from '../../lib/services/serviceRequestsService';
import { isDemoMode } from '../../lib/services/serviceHelpers';
import { formatCurrency } from '../../lib/utils';

const STATUS_HE: Record<string, string> = {
  unpaid: 'לא שולם',
  paid: 'שולם',
  partial: 'שולם חלקית',
  cancelled: 'בוטל',
};

export function ExpensesPage() {
  const { user } = useAuth();
  useSetPageHeader('הוצאות תפעול', 'רישום ידני אחרי אישור — בלי סכומי הדגמה');
  const [propertyId, setPropertyId] = useState('');
  const [unitId, setUnitId] = useState('');
  const [vendorId, setVendorId] = useState('');
  const [category, setCategory] = useState('');
  const [amount, setAmount] = useState('');
  const [vatAmount, setVatAmount] = useState('');
  const [expenseDate, setExpenseDate] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user?.id) {
      return {
        expenses: null,
        properties: [] as Array<{ id: string; title: string; units: Array<{ id: string; unit_number: string }> }>,
        vendors: [] as Array<{ id: string; name: string }>,
      };
    }
    const ids = await fetchAccessiblePropertyIds(user.id, user.role);
    const [expenses, properties, vendors] = await Promise.all([
      fetchOperatingExpenses(ids),
      fetchProperties(undefined, { portfolio: 'managed' }),
      fetchVendorsForSession(user.id),
    ]);
    return {
      expenses,
      properties: properties
        .filter((row) => ids.includes(row.id))
        .map((row) => ({
          id: row.id,
          title: row.title,
          units: row.units.map((unit) => ({ id: unit.id, unit_number: unit.unit_number })),
        })),
      vendors: vendors.vendors.map((row) => ({ id: row.id, name: row.name })),
    };
  }, [user?.id, user?.role]);

  const { data, loading, error, reload } = useAsyncData(load, [load]);
  const expenses = data?.expenses;
  const properties = data?.properties ?? [];
  const vendors = data?.vendors ?? [];
  const units = properties.find((row) => row.id === propertyId)?.units ?? [];
  const total = expenses?.available ? sumOperatingExpenses(expenses.rows) : null;

  async function handleCreate() {
    if (!user?.id) return;
    setSaving(true);
    setSaveMessage(null);
    try {
      const result = await createOperatingExpense({
        managerId: user.id,
        propertyId,
        unitId: unitId || null,
        vendorId: vendorId || null,
        category,
        amount: Number(amount),
        vatAmount: vatAmount === '' ? null : Number(vatAmount),
        expenseDate,
        description,
      });
      setSaveMessage(result.messageHe);
      if (result.saved) {
        setCategory('');
        setAmount('');
        setVatAmount('');
        setDescription('');
        setUnitId('');
        setVendorId('');
        await reload();
      }
    } catch (err) {
      setSaveMessage(err instanceof Error ? err.message : 'שמירת ההוצאה נכשלה');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="workspace-page-stack" dir="rtl" data-testid="expenses-page">
      <GlobalPortfolioBanner moduleLabel="הוצאות תפעול" globalPath="/broker/expenses" />
      {isDemoMode() ? (
        <p className="rounded-xl border border-border bg-muted/40 px-4 py-2 text-sm text-muted-foreground">
          מצב הדגמה — אין רישום הוצאות עסקיות ואין הצגת סכומי דוגמה כהוצאות אמיתיות.
        </p>
      ) : null}
      <BrokerWorkspaceShell
        scope="global"
        loading={loading}
        kpis={null}
        actions={
          <Link to="/broker/invoices" className="text-sm font-medium text-primary hover:underline">
            חשבוניות לאישור
          </Link>
        }
      >
        {error ? (
          <p className="rounded-xl border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive">
            לא ניתן לטעון הוצאות. {error}
          </p>
        ) : null}
        {expenses ? <p className="text-sm text-muted-foreground">{expenses.messageHe}</p> : null}
        {total != null ? <p className="text-sm font-medium">סה״כ הוצאות פעילות: {formatCurrency(total)}</p> : null}

        {expenses?.available ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">רישום הוצאה</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm">
                נכס
                <select
                  className="mt-1 h-10 w-full rounded-xl border border-border bg-background px-3 text-sm"
                  value={propertyId}
                  onChange={(e) => {
                    setPropertyId(e.target.value);
                    setUnitId('');
                  }}
                >
                  <option value="">בחרו נכס</option>
                  {properties.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.title}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm">
                יחידה
                <select
                  className="mt-1 h-10 w-full rounded-xl border border-border bg-background px-3 text-sm"
                  value={unitId}
                  onChange={(e) => setUnitId(e.target.value)}
                  disabled={!propertyId}
                >
                  <option value="">כל הנכס</option>
                  {units.map((row) => (
                    <option key={row.id} value={row.id}>
                      יחידה {row.unit_number}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm">
                ספק
                <select
                  className="mt-1 h-10 w-full rounded-xl border border-border bg-background px-3 text-sm"
                  value={vendorId}
                  onChange={(e) => setVendorId(e.target.value)}
                >
                  <option value="">ללא ספק</option>
                  {vendors.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.name}
                    </option>
                  ))}
                </select>
              </label>
              <Input label="קטגוריה" value={category} onChange={(e) => setCategory(e.target.value)} />
              <Input label="סכום" value={amount} onChange={(e) => setAmount(e.target.value)} />
              <Input
                label="מע״מ (ריק = לא ידוע)"
                value={vatAmount}
                onChange={(e) => setVatAmount(e.target.value)}
              />
              <Input label="תאריך" type="date" value={expenseDate} onChange={(e) => setExpenseDate(e.target.value)} />
              <Input label="תיאור" value={description} onChange={(e) => setDescription(e.target.value)} />
              <div className="sm:col-span-2">
                <Button type="button" disabled={saving} onClick={() => void handleCreate()}>
                  שמירת הוצאה
                </Button>
                {saveMessage ? <p className="mt-2 text-sm text-muted-foreground">{saveMessage}</p> : null}
              </div>
            </CardContent>
          </Card>
        ) : null}

        {expenses?.available && expenses.rows.length === 0 ? (
          <EmptyState icon={Receipt} title="אין הוצאות רשומות" description="הוצאה נרשמת רק אחרי הזנה או אישור חשבונית." />
        ) : null}

        {expenses?.available && expenses.rows.length > 0 ? (
          <ul className="space-y-2">
            {expenses.rows.map((row) => (
              <li key={row.id} className="rounded-xl border border-border/80 px-3 py-2 text-sm">
                <p className="font-medium">
                  {row.category} · {formatCurrency(row.amount)}
                </p>
                <p className="text-muted-foreground">
                  {formatBusinessDate(row.expense_date)} · {STATUS_HE[row.payment_status] ?? row.payment_status}
                  {row.vat_amount == null ? ' · מע״מ לא ידוע' : ` · מע״מ ${formatCurrency(row.vat_amount)}`}
                </p>
                {row.description ? <p>{row.description}</p> : null}
                {row.payment_status !== 'cancelled' ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {row.payment_status !== 'paid' ? (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          void markOperatingExpensePaid(row.id).then(async (result) => {
                            setSaveMessage(result.messageHe);
                            if (result.saved) await reload();
                          });
                        }}
                      >
                        סימון כשולם
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        void cancelOperatingExpense(row.id).then(async (result) => {
                          setSaveMessage(result.messageHe);
                          if (result.saved) await reload();
                        });
                      }}
                    >
                      ביטול הוצאה
                    </Button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
      </BrokerWorkspaceShell>
    </div>
  );
}
