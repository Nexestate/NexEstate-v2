import { Receipt } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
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
import { downloadInvoiceSource } from '../../lib/invoices/invoiceServerStore';
import {
  cancelOperatingExpense,
  createOperatingExpense,
  expenseTotalIncludingVat,
  fetchOperatingExpenses,
  filterOperatingExpenses,
  markOperatingExpensePaid,
  OPERATING_EXPENSE_CATEGORIES,
  sumOperatingExpenses,
  updateOperatingExpense,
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
  const [paymentStatus, setPaymentStatus] = useState<'unpaid' | 'paid' | 'partial'>('unpaid');
  const [documentPath, setDocumentPath] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [listPropertyId, setListPropertyId] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editAmount, setEditAmount] = useState('');
  const [editVat, setEditVat] = useState('');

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
  const visibleRows = useMemo(
    () =>
      expenses?.available
        ? filterOperatingExpenses(expenses.rows, {
            query,
            status: statusFilter,
            propertyId: listPropertyId,
          })
        : [],
    [expenses, query, statusFilter, listPropertyId],
  );
  const total = expenses?.available ? sumOperatingExpenses(visibleRows) : null;
  const previewTotal =
    amount !== '' && vatAmount !== '' && Number.isFinite(Number(amount)) && Number.isFinite(Number(vatAmount))
      ? Number(amount) + Number(vatAmount)
      : null;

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
        amount: amount.trim() ? Number(amount) : NaN,
        vatAmount: vatAmount === '' ? null : Number(vatAmount),
        expenseDate,
        description,
        paymentStatus,
        documentPath: documentPath.trim() || null,
      });
      setSaveMessage(result.messageHe);
      if (result.saved) {
        setCategory('');
        setAmount('');
        setVatAmount('');
        setDescription('');
        setUnitId('');
        setVendorId('');
        setDocumentPath('');
        setPaymentStatus('unpaid');
        await reload();
      }
    } catch (err) {
      setSaveMessage(err instanceof Error ? err.message : 'שמירת ההוצאה נכשלה');
    } finally {
      setSaving(false);
    }
  }

  function propertyTitle(id: string) {
    return properties.find((row) => row.id === id)?.title ?? 'נכס';
  }
  function unitLabel(property: string, unit: string | null) {
    if (!unit) return 'כל הנכס';
    return properties.find((row) => row.id === property)?.units.find((row) => row.id === unit)?.unit_number ?? 'יחידה';
  }
  function vendorName(id: string | null) {
    if (!id) return 'ללא ספק';
    return vendors.find((row) => row.id === id)?.name ?? 'ספק';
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
              <label className="text-sm">
                קטגוריה
                <select
                  className="mt-1 h-10 w-full rounded-xl border border-border bg-background px-3 text-sm"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  <option value="">בחרו קטגוריה</option>
                  {OPERATING_EXPENSE_CATEGORIES.map((row) => (
                    <option key={row} value={row}>
                      {row}
                    </option>
                  ))}
                </select>
              </label>
              <Input label="סכום לפני מע״מ" value={amount} onChange={(e) => setAmount(e.target.value)} />
              <Input
                label="מע״מ (ריק = לא ידוע)"
                value={vatAmount}
                onChange={(e) => setVatAmount(e.target.value)}
              />
              <p className="text-sm text-muted-foreground sm:col-span-2">
                {previewTotal == null ? 'סכום כולל יוצג רק כשמע״מ ידוע.' : `סכום כולל: ${formatCurrency(previewTotal)}`}
              </p>
              <Input label="תאריך" type="date" value={expenseDate} onChange={(e) => setExpenseDate(e.target.value)} />
              <label className="text-sm">
                סטטוס תשלום
                <select
                  className="mt-1 h-10 w-full rounded-xl border border-border bg-background px-3 text-sm"
                  value={paymentStatus}
                  onChange={(e) => setPaymentStatus(e.target.value as typeof paymentStatus)}
                >
                  <option value="unpaid">לא שולם</option>
                  <option value="partial">שולם חלקית</option>
                  <option value="paid">שולם</option>
                </select>
              </label>
              <Input label="תיאור" value={description} onChange={(e) => setDescription(e.target.value)} />
              <Input
                label="נתיב חשבונית מצורפת (אופציונלי)"
                value={documentPath}
                onChange={(e) => setDocumentPath(e.target.value)}
              />
              <div className="sm:col-span-2">
                <Button type="button" disabled={saving} onClick={() => void handleCreate()}>
                  שמירת הוצאה
                </Button>
                {saveMessage ? <p className="mt-2 text-sm text-muted-foreground">{saveMessage}</p> : null}
              </div>
            </CardContent>
          </Card>
        ) : null}

        {expenses?.available ? (
          <div className="grid gap-3 sm:grid-cols-3">
            <Input label="חיפוש" value={query} onChange={(e) => setQuery(e.target.value)} />
            <label className="text-sm">
              סינון סטטוס
              <select
                className="mt-1 h-10 w-full rounded-xl border border-border bg-background px-3 text-sm"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="">הכל</option>
                <option value="unpaid">לא שולם</option>
                <option value="partial">שולם חלקית</option>
                <option value="paid">שולם</option>
                <option value="cancelled">בוטל</option>
              </select>
            </label>
            <label className="text-sm">
              סינון נכס
              <select
                className="mt-1 h-10 w-full rounded-xl border border-border bg-background px-3 text-sm"
                value={listPropertyId}
                onChange={(e) => setListPropertyId(e.target.value)}
              >
                <option value="">כל הנכסים</option>
                {properties.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.title}
                  </option>
                ))}
              </select>
            </label>
          </div>
        ) : null}

        {expenses?.available && visibleRows.length === 0 ? (
          <EmptyState icon={Receipt} title="אין הוצאות רשומות" description="הוצאה נרשמת רק אחרי הזנה או אישור חשבונית." />
        ) : null}

        {expenses?.available && visibleRows.length > 0 ? (
          <ul className="space-y-2">
            {visibleRows.map((row) => {
              const inclusive = expenseTotalIncludingVat(row);
              return (
                <li key={row.id} className="rounded-xl border border-border/80 px-3 py-2 text-sm">
                  <p className="font-medium">
                    {row.category} · {formatCurrency(row.amount)} לפני מע״מ
                  </p>
                  <p className="text-muted-foreground">
                    {propertyTitle(row.property_id)} · יחידה {unitLabel(row.property_id, row.unit_id)} · {vendorName(row.vendor_id)}
                  </p>
                  <p className="text-muted-foreground">
                    {formatBusinessDate(row.expense_date)} · {STATUS_HE[row.payment_status] ?? row.payment_status}
                    {row.vat_amount == null ? ' · מע״מ לא ידוע' : ` · מע״מ ${formatCurrency(row.vat_amount)}`}
                    {inclusive == null ? '' : ` · כולל ${formatCurrency(inclusive)}`}
                  </p>
                  {row.description ? <p>{row.description}</p> : null}
                  {row.document_path && user?.id && row.document_path.startsWith(`${user.id}/invoices/`) ? (
                    <Button variant="outline" size="sm" onClick={() => {
                      void downloadInvoiceSource(user.id, row.document_path!, row.document_path!.split('/').pop()!)
                        .catch((error) => setSaveMessage(error.message));
                    }}>הורדת חשבונית</Button>
                  ) : row.document_path ? <p className="text-xs text-muted-foreground">חשבונית: {row.document_path}</p> : null}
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
                            }).catch(() => setSaveMessage('סימון ההוצאה נכשל. בדקו את ההרשאות והסטטוס.'));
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
                          setEditingId(row.id);
                          setEditAmount(String(row.amount));
                          setEditVat(row.vat_amount == null ? '' : String(row.vat_amount));
                        }}
                      >
                        עריכה
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          void cancelOperatingExpense(row.id).then(async (result) => {
                            setSaveMessage(result.messageHe);
                            if (result.saved) await reload();
                          }).catch(() => setSaveMessage('ביטול ההוצאה נכשל. בדקו את ההרשאות והסטטוס.'));
                        }}
                      >
                        ביטול הוצאה
                      </Button>
                    </div>
                  ) : null}
                  {editingId === row.id ? (
                    <div className="mt-2 grid gap-2 sm:grid-cols-3">
                      <Input label="סכום לפני מע״מ" value={editAmount} onChange={(e) => setEditAmount(e.target.value)} />
                      <Input label="מע״מ" value={editVat} onChange={(e) => setEditVat(e.target.value)} />
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          void updateOperatingExpense(row.id, {
                            amount: editAmount.trim() ? Number(editAmount) : NaN,
                            vatAmount: editVat === '' ? null : Number(editVat),
                          }).then(async (result) => {
                            setSaveMessage(result.messageHe);
                            if (result.saved) {
                              setEditingId(null);
                              await reload();
                            }
                          }).catch(() => setSaveMessage('עדכון ההוצאה נכשל. בדקו את ההרשאות והנתונים.'));
                        }}
                      >
                        שמירת עריכה
                      </Button>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : null}
      </BrokerWorkspaceShell>
    </div>
  );
}
