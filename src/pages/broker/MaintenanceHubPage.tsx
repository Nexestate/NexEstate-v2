import { AlertTriangle, Calendar, Plus, Wrench } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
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
import { fetchAccessibleProperties, fetchProperties } from '../../lib/services';
import {
  fetchServiceRequestsForProperties,
  type ServiceRequestDisplay,
} from '../../lib/services/serviceRequestsService';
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
  const [liveRows, setLiveRows] = useState<ServiceRequestDisplay[]>([]);
  const [liveSource, setLiveSource] = useState<'live' | 'dev' | 'loading'>('loading');
  const [properties, setProperties] = useState<Array<{ id: string; title: string }>>([]);
  const [propertyId, setPropertyId] = useState('');
  const [category, setCategory] = useState('אינסטלציה');
  const [priority, setPriority] = useState<'low' | 'normal' | 'urgent'>('normal');
  const [notes, setNotes] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [vendorId, setVendorId] = useState('');
  const [expectedCost, setExpectedCost] = useState('');

  const today = businessTodayYmd();

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    void (async () => {
      const props = await fetchAccessibleProperties(user.id, user.role).catch(() => []);
      if (cancelled) return;
      setProperties(props.map((p) => ({ id: p.id, title: p.title })));
      if (!isDemoMode()) {
        const result = await fetchServiceRequestsForProperties(props.map((p) => p.id)).catch(() => ({
          orders: [] as ServiceRequestDisplay[],
          source: 'live' as const,
        }));
        if (cancelled) return;
        setLiveRows(result.orders);
        setLiveSource(result.source);
      } else {
        setLiveSource('dev');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.id, user?.role]);

  const kpis = useMemo(() => {
    if (!isDemoMode()) {
      const open = liveRows.filter((r) => r.status === 'open' || r.status === 'scheduled');
      return { open: open.length, overdue: 0, dueToday: 0, costByProperty: new Map<string, number>() };
    }
    const open = rows.filter((r) => r.status === 'open' || r.status === 'scheduled');
    const overdue = open.filter((r) => r.due_date && r.due_date < today);
    const dueToday = open.filter((r) => r.due_date === today);
    const costByProperty = new Map<string, number>();
    for (const r of rows) {
      const c = r.actual_cost ?? r.expected_cost ?? r.cost ?? 0;
      costByProperty.set(r.property_id, (costByProperty.get(r.property_id) ?? 0) + c);
    }
    return { open: open.length, overdue: overdue.length, dueToday: dueToday.length, costByProperty };
  }, [liveRows, rows, today]);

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
          : liveSource === 'loading'
            ? 'טוען קריאות שירות מהמערכת…'
            : 'קריאות השירות נטענות מטבלת service_requests. פתיחת קריאה חדשה נשארת חסומה עד אישור כתיבה.'}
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
            נכס
            <select
              className="mt-1 h-10 w-full rounded-lg border border-border px-3"
              value={propertyId}
              onChange={(e) => setPropertyId(e.target.value)}
            >
              <option value="">בחרו נכס</option>
              {properties.map((property) => (
                <option key={property.id} value={property.id}>
                  {property.title}
                </option>
              ))}
            </select>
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
          {!isDemoMode() ? (
            liveRows.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {liveSource === 'loading' ? 'טוען קריאות…' : 'אין קריאות שירות בנכסים המורשים.'}
              </p>
            ) : (
              liveRows.map((row) => (
                <div
                  key={row.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border px-3 py-2"
                >
                  <div>
                    <p className="font-medium">{row.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {row.unitLabel} · נפתח {formatBusinessDate(row.openedAt.slice(0, 10))}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Badge variant="outline">{row.status}</Badge>
                    <Badge variant="primary">{row.priority}</Badge>
                  </div>
                </div>
              ))
            )
          ) : rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">אין קריאות במצב ההדגמה.</p>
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