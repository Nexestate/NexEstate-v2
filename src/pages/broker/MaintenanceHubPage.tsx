import { AlertTriangle, Calendar, Plus, Wrench } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BrokerWorkspaceShell } from '../../components/broker/BrokerWorkspaceShell';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import { useAuth } from '../../contexts/AuthContext';
import { useSetPageHeader } from '../../contexts/PageHeaderContext';
import { useVendorsList } from '../../hooks/useVendorsList';
import { createDevServiceRequest, listAllDevServiceRequests } from '../../lib/maintenance/opsDevStore';
import type { OpsServiceRequestRecord } from '../../lib/maintenance/opsModels';
import { fetchProperties } from '../../lib/services';
import { businessTodayYmd } from '../../lib/datetimeIl';
import { isDemoMode } from '../../lib/services/serviceHelpers';
import { formatBusinessDate } from '../../lib/datetimeIl';
import { StatCard, StatCardGrid } from '../../components/dashboard/StatCard';

export function MaintenanceHubPage() {
  useSetPageHeader('מרכז תחזוקה');
  const { user } = useAuth();
  const { vendors } = useVendorsList(user?.id);
  const [rows, setRows] = useState<OpsServiceRequestRecord[]>(() =>
    isDemoMode() ? listAllDevServiceRequests() : [],
  );
  const [propertyId, setPropertyId] = useState('');
  const [category, setCategory] = useState('אינסטלציה');
  const [priority, setPriority] = useState<'low' | 'normal' | 'urgent'>('normal');
  const [notes, setNotes] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [vendorId, setVendorId] = useState('');
  const [expectedCost, setExpectedCost] = useState('');

  const today = businessTodayYmd();

  const kpis = useMemo(() => {
    const open = rows.filter((r) => r.status === 'open' || r.status === 'scheduled');
    const overdue = open.filter((r) => r.due_date && r.due_date < today);
    const dueToday = open.filter((r) => r.due_date === today);
    const costByProperty = new Map<string, number>();
    for (const r of rows) {
      const c = r.actual_cost ?? r.expected_cost ?? r.cost ?? 0;
      costByProperty.set(r.property_id, (costByProperty.get(r.property_id) ?? 0) + c);
    }
    return { open: open.length, overdue: overdue.length, dueToday: dueToday.length, costByProperty };
  }, [rows, today]);

  async function handleCreate() {
    if (!user?.id || !propertyId.trim() || !notes.trim()) return;
    const props = await fetchProperties(user.id).catch(() => []);
    const prop = props.find((p) => p.id === propertyId);
    const record = createDevServiceRequest({
      userId: user.id,
      propertyId,
      tenantId: null,
      notes,
      orgId: 'org-local',
      unitLabel: '—',
      category,
      priority,
      due_date: dueDate || null,
      vendor_id: vendorId || null,
      expected_cost: expectedCost ? Number(expectedCost) : null,
      quote_amount: expectedCost ? Number(expectedCost) : null,
    });
    setRows(listAllDevServiceRequests());
    void record;
    setNotes('');
    setDueDate('');
    setExpectedCost('');
    void prop;
  }

  return (
    <div className="workspace-page-stack">
      <p className="rounded-xl border border-border bg-muted/40 px-4 py-2 text-sm text-muted-foreground">
        {isDemoMode()
          ? 'מצב הדגמה — קריאות השירות במסך זה נשמרות מקומית ואינן נתוני פרודקשן.'
          : 'קריאות שירות מקומיות. חיבור לטבלת service_requests בפרודקשן ממתין לאישור אחרי גיבוי.'}
      </p>
    <BrokerWorkspaceShell
      scope="global"
      kpis={
        <StatCardGrid className="workspace-kpi-rail">
          <StatCard label="קריאות פתוחות" value={kpis.open} icon={Wrench} color="#2563eb" />
          <StatCard label="באיחור" value={kpis.overdue} icon={AlertTriangle} color="#d97706" />
          <StatCard label="להיום" value={kpis.dueToday} icon={Calendar} color="#059669" />
          <StatCard label="ספקים" value={vendors.length} icon={Wrench} color="#6366f1" to="/broker/vendors" />
        </StatCardGrid>
      }
      actions={
        <Link to="/broker/vendors" className="text-sm font-medium text-primary hover:underline">
          ניהול ספקים
        </Link>
      }
    >
      <Card className="dashboard-section section-flat-mobile">
        <CardHeader>
          <CardTitle className="text-section-title">פתיחת קריאת שירות</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm">
            מזהה נכס
            <input
              className="mt-1 h-10 w-full rounded-lg border border-border px-3"
              value={propertyId}
              onChange={(e) => setPropertyId(e.target.value)}
              placeholder="מזהה נכס מהמערכת"
            />
          </label>
          <label className="text-sm">
            קטגוריה
            <select
              className="mt-1 h-10 w-full rounded-lg border border-border px-3"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {['אינסטלציה', 'חשמל', 'מיזוג', 'ניקיון', 'מעלית', 'אחר'].map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            דחיפות
            <select
              className="mt-1 h-10 w-full rounded-lg border border-border px-3"
              value={priority}
              onChange={(e) => setPriority(e.target.value as typeof priority)}
            >
              <option value="low">נמוכה</option>
              <option value="normal">רגילה</option>
              <option value="urgent">דחופה</option>
            </select>
          </label>
          <label className="text-sm">
            תאריך יעד
            <input
              type="date"
              className="mt-1 h-10 w-full rounded-lg border border-border px-3"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </label>
          <label className="text-sm sm:col-span-2">
            תיאור
            <textarea
              className="mt-1 min-h-20 w-full rounded-lg border border-border p-3"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </label>
          <label className="text-sm">
            ספק
            <select
              className="mt-1 h-10 w-full rounded-lg border border-border px-3"
              value={vendorId}
              onChange={(e) => setVendorId(e.target.value)}
            >
              <option value="">ללא</option>
              {vendors.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            עלות צפויה (₪)
            <input
              className="mt-1 h-10 w-full rounded-lg border border-border px-3"
              value={expectedCost}
              onChange={(e) => setExpectedCost(e.target.value)}
              inputMode="decimal"
            />
          </label>
          <Button
            type="button"
            className="sm:col-span-2"
            onClick={() => void handleCreate()}
            disabled={!isDemoMode() || !propertyId.trim() || !notes.trim()}
          >
            <Plus className="h-4 w-4" />
            פתיחת קריאה (הדגמה)
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">קריאות פעילות</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">אין קריאות — במצב פרוד הטבלה תיטען מ-DB לאחר אישור.</p>
          ) : (
            rows.map((row) => (
              <div
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border px-3 py-2"
              >
                <div>
                  <p className="font-medium">{row.notes?.split('\n')[0] ?? 'קריאה'}</p>
                  <p className="text-xs text-muted-foreground">
                    {row.category ?? 'כללי'} · {row.unit_label} · נפתח {formatBusinessDate(row.created_at.slice(0, 10))}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {row.due_date && row.due_date < today ? (
                    <Badge variant="warning">באיחור</Badge>
                  ) : null}
                  <Badge variant="outline">{row.status}</Badge>
                  <Badge variant="primary">{row.priority}</Badge>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </BrokerWorkspaceShell>
    </div>
  );
}