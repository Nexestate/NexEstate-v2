import {
  AlertCircle,
  ArrowRight,
  Building2,
  ExternalLink,
  Eye,
  FileText,
  Grid3X3,
  Lock,
  MapPin,
  RefreshCw,
  Share2,
  Shield,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AdminPropertyInspectAuditTrail } from '../../components/admin/AdminPropertyInspectAuditTrail';
import { ManagedUnitsTable } from '../../components/broker/ManagedUnitsTable';
import { StatCard, StatCardGrid } from '../../components/dashboard/StatCard';
import { PropertyFinancePanel } from '../../components/finance/PropertyFinancePanel';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { PageLoader } from '../../components/ui/PageLoader';
import { Tabs } from '../../components/ui/Tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../components/ui/Table';
import { useAuth } from '../../contexts/AuthContext';
import { recordAdminPropertyInspectSession } from '../../lib/adminPropertyInspectAudit';
import { summarizePropertyOccupancy } from '../../lib/adminPropertyOccupancy';
import { PROPERTY_KIND_LABELS } from '../../lib/constants';
import { loadAdminPropertyDrilldown, type AdminPropertyDrilldown } from '../../lib/services/adminPropertyDrilldownService';
import { ServiceError } from '../../lib/services/serviceHelpers';
import { formatShortDate } from '../../lib/propertyWorkspace';
import { formatCurrency } from '../../lib/utils';
import type { PropertyKind } from '../../types';
import { TENANT_STATUS_LABELS, UNIT_STATUS_LABELS } from '../../types/domain';

type DrillTab = 'overview' | 'units' | 'leases' | 'tenants' | 'shares' | 'finance';

const PERMISSION_LABELS = { view: 'צפייה', edit: 'עריכה', admin: 'מנהל' } as const;

const TAB_HINTS: Record<DrillTab, string> = {
  overview: 'סיכום נכס, תפוסה והכנסה — ללא עריכה.',
  units: 'פירוט יחידות לקריאה בלבד; עדכונים במרחב הברוקר.',
  leases: 'חוזים משויכים לנכס — תצוגת מטא-דאטה.',
  tenants: 'שוכרים; פרטי קשר מוסתרים בצפיית פלטפורמה.',
  shares: 'שיתופי גישה פעילים לנכס.',
  finance: 'כרטסת מלאה רק עם הרשאת עסק והפעלת Finance Ledger.',
};

export function AdminPropertyDrilldownPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const tab = (searchParams.get('tab') as DrillTab) || 'overview';

  const [payload, setPayload] = useState<AdminPropertyDrilldown | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async (mode: 'initial' | 'refresh' = 'initial') => {
    if (!id) {
      setLoading(false);
      setError('מזהה נכס חסר.');
      return;
    }
    if (!user?.id) {
      setLoading(false);
      setError('יש להתחבר כדי לצפות בנכס.');
      return;
    }
    if (mode === 'initial') setLoading(true);
    else setRefreshing(true);
    setError('');
    try {
      const data = await loadAdminPropertyDrilldown(id, { id: user.id, role: user.role });
      if (!data) {
        setPayload(null);
        setError('הנכס לא נמצא.');
        return;
      }
      setPayload(data);
      if (data.access.viewMode === 'platform_inspect' && data.access.canPlatformInspect) {
        recordAdminPropertyInspectSession({
          propertyId: data.property.id,
          propertyTitle: data.property.title,
          viewMode: data.access.viewMode,
          actorId: user.id,
          tab: searchParams.get('tab') ?? 'overview',
        });
      }
    } catch (err) {
      setPayload(null);
      setError(err instanceof ServiceError ? err.message : 'לא הצלחנו לטעון את פרטי הנכס.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [id, user?.id, user?.role, searchParams]);

  useEffect(() => {
    void load();
  }, [load]);

  const tabs = useMemo(() => {
    if (!payload) return [];
    const base = [
      { id: 'overview', label: 'סקירה' },
      { id: 'units', label: 'יחידות', count: payload.property.units.length },
      { id: 'leases', label: 'חוזים', count: payload.leases.length },
      { id: 'tenants', label: 'שוכרים', count: payload.tenants.length },
      { id: 'shares', label: 'שיתופים', count: payload.shares.length },
    ];
    if (payload.access.canViewFinanceLedger || payload.access.canPlatformInspect) {
      base.push({ id: 'finance', label: 'כספים' });
    }
    return base;
  }, [payload]);

  const setTab = (next: string) => {
    const params = new URLSearchParams(searchParams);
    if (next === 'overview') params.delete('tab');
    else params.set('tab', next);
    setSearchParams(params, { replace: true });
  };

  if (loading) return <PageLoader />;
  if (!payload) {
    return (
      <div className="space-y-6" dir="rtl">
        <PageHeader title="נכס" description="צפייה ניהולית" />
        <EmptyState
          icon={error ? AlertCircle : Building2}
          title="לא ניתן להציג נכס"
          description={error || 'בדקו הרשאות או מזהה נכס.'}
          actionLabel={error ? 'נסה שוב' : 'חזרה לרשימת נכסים'}
          onAction={() => (error ? void load('refresh') : navigate('/admin/properties'))}
        />
      </div>
    );
  }

  const { property, leases, tenants, shares, access, brokerLabel } = payload;
  const occupancySummary = summarizePropertyOccupancy(property.units);
  const occupancy = occupancySummary.occupancyPercent;

  const tabIds = new Set(tabs.map((t) => t.id));
  const effectiveTab = tabIds.has(tab) ? tab : 'overview';

  return (
    <div className="space-y-6" dir="rtl">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <Link
            to="/admin/properties"
            className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary"
          >
            <ArrowRight className="h-4 w-4" />
            כל הנכסים
          </Link>
          <PageHeader
            title={property.title}
            description={`${property.city}${property.address ? ` · ${property.address}` : ''}`}
          />
          <p className="-mt-4 inline-flex items-center gap-1 text-sm text-muted-foreground">
            <MapPin className="h-4 w-4" />
            מיקום הנכס
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" disabled={refreshing} onClick={() => void load('refresh')}>
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            רענון
          </Button>
          <Badge variant="outline" className="gap-1">
            <Shield className="h-3.5 w-3.5" />
            {access.viewMode === 'platform_inspect' ? 'צפיית פלטפורמה' : 'נציג עסקי'}
          </Badge>
          {access.canOpenBusinessWorkspace ? (
            <Link to={`/broker/properties/${property.id}`}>
              <Button>
                <ExternalLink className="h-4 w-4" />
                מרחב ניהול עסקי
              </Button>
            </Link>
          ) : (
            <Button variant="outline" disabled title="נדרשת הרשאת עסק מפורשת (בעלים/שיתוף עריכה)">
              <Lock className="h-4 w-4" />
              ללא גישת ניהול עסקי
            </Button>
          )}
        </div>
      </div>

      <Card className="border-primary/25 bg-primary/5">
        <CardContent className="flex flex-wrap items-start gap-3 py-4 text-sm text-muted-foreground">
          <Eye className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <div className="space-y-1">
            <p className="font-medium text-foreground">ביקורת וצפייה ניהולית</p>
            <p>{access.auditHint}</p>
            <p className="text-xs">
              הרשאת עסק: {access.businessPermission ?? 'ללא'} · כרטסת:{' '}
              {access.canViewFinanceLedger ? 'מותרת' : 'חסומה'} · עריכה: אין ממרחב אדמין.
            </p>
          </div>
        </CardContent>
      </Card>

      {payload.loadWarnings.length > 0 && (
        <Card className="border-warning/40 bg-warning/5">
          <CardContent className="py-3 text-sm">
            {payload.loadWarnings.map((w) => (
              <div key={w}>{w}</div>
            ))}
          </CardContent>
        </Card>
      )}

      <AdminPropertyInspectAuditTrail propertyId={property.id} viewMode={access.viewMode} />

      <Tabs tabs={tabs} active={effectiveTab} onChange={setTab} sticky variant="embedded" />
      <p className="text-sm text-muted-foreground">{TAB_HINTS[effectiveTab]}</p>

      {effectiveTab === 'overview' && (
        <div className="space-y-6">
          <StatCardGrid>
            <StatCard icon={Building2} label="יחידות" value={String(property.totalUnits)} color="#3b82f6" />
            <StatCard
              icon={Users}
              label="תפוסה"
              value={`${occupancy}% · ${occupancySummary.occupiedUnits}/${occupancySummary.totalUnits}`}
              color="#10b981"
            />
            <StatCard
              icon={Shield}
              label="הכנסה חודשית (סיכום)"
              value={formatCurrency(property.monthlyIncome)}
              color="#8b5cf6"
            />
            <StatCard
              icon={Users}
              label="חוזים פעילים"
              value={String(leases.filter((l) => l.is_active).length)}
              color="#f59e0b"
            />
          </StatCardGrid>

          <Card>
            <CardHeader>
              <CardTitle>פילוח תפוסה לפי סטטוס יחידה</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {occupancySummary.breakdown.length === 0 ? (
                <p className="text-sm text-muted-foreground">אין יחידות לפילוח.</p>
              ) : (
                occupancySummary.breakdown.map((row) => (
                  <Badge key={row.status} variant="outline" className="gap-1">
                    {row.label}: {row.count}
                  </Badge>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>פרטי נכס</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2 text-sm">
              <div>
                <span className="text-muted-foreground">סוג: </span>
                {PROPERTY_KIND_LABELS[property.kind as PropertyKind] ?? property.kind}
              </div>
              <div>
                <span className="text-muted-foreground">מתווך/מנהל: </span>
                {brokerLabel ?? '—'}
              </div>
              <div>
                <span className="text-muted-foreground">סטטוס: </span>
                {property.status}
              </div>
              <div>
                <span className="text-muted-foreground">מזהה: </span>
                <span className="font-mono text-xs">{property.id}</span>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {effectiveTab === 'units' && (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
            <CardTitle>יחידות ותפוסה (קריאה בלבד)</CardTitle>
            {access.canOpenBusinessWorkspace ? (
              <Link to={`/broker/properties/${property.id}`}>
                <Button variant="outline" size="sm">
                  <ExternalLink className="h-4 w-4" />
                  עריכה במרחב עסקי
                </Button>
              </Link>
            ) : null}
          </CardHeader>
          <CardContent>
            {property.units.length === 0 ? (
              <EmptyState icon={Grid3X3} title="אין יחידות" description="לא הוגדרו יחידות לנכס זה." />
            ) : (
              <ManagedUnitsTable
                propertyId={property.id}
                property={property}
                units={property.units}
                readOnly
              />
            )}
          </CardContent>
        </Card>
      )}

      {effectiveTab === 'leases' && (
        <Card>
          <CardHeader>
            <CardTitle>חוזי שכירות</CardTitle>
          </CardHeader>
          <CardContent>
            {leases.length === 0 ? (
              <EmptyState icon={FileText} title="אין חוזים" description="לא נמצאו חוזים פעילים לנכס." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>שוכר</TableHead>
                    <TableHead>יחידה</TableHead>
                    <TableHead>התחלה</TableHead>
                    <TableHead>סיום</TableHead>
                    <TableHead>דמי שכירות</TableHead>
                    <TableHead>סטטוס</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {leases.map((lease) => (
                    <TableRow key={lease.id}>
                      <TableCell>{lease.tenant_name ?? '—'}</TableCell>
                      <TableCell>{lease.unit_number ?? '—'}</TableCell>
                      <TableCell>{formatShortDate(lease.start_date)}</TableCell>
                      <TableCell>{lease.end_date ? formatShortDate(lease.end_date) : '—'}</TableCell>
                      <TableCell>{formatCurrency(lease.monthly_rent)}</TableCell>
                      <TableCell>
                        <Badge variant={lease.is_active ? 'success' : 'outline'}>
                          {lease.is_active ? 'פעיל' : 'לא פעיל'}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {effectiveTab === 'tenants' && (
        <Card>
          <CardHeader>
            <CardTitle>שוכרים</CardTitle>
          </CardHeader>
          <CardContent>
            {tenants.length === 0 ? (
              <EmptyState icon={Users} title="אין שוכרים" description="לא נמצאו שוכרים משויכים לנכס." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>שם</TableHead>
                    <TableHead>סטטוס</TableHead>
                    <TableHead>טלפון</TableHead>
                    <TableHead>אימייל</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {tenants.map((tenant) => (
                    <TableRow key={tenant.id}>
                      <TableCell>{tenant.full_name}</TableCell>
                      <TableCell>{TENANT_STATUS_LABELS[tenant.status] ?? tenant.status}</TableCell>
                      <TableCell>{access.canViewTenantPii ? (tenant.phone ?? '—') : 'מוסתר'}</TableCell>
                      <TableCell>{access.canViewTenantPii ? (tenant.email ?? '—') : 'מוסתר'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {effectiveTab === 'shares' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <CardTitle>שיתופי גישה</CardTitle>
            <Link to="/admin/shares">
              <Button variant="outline" size="sm">
                כל השיתופים
              </Button>
            </Link>
          </CardHeader>
          <CardContent>
            {shares.length === 0 ? (
              <EmptyState icon={Share2} title="אין שיתופים" description="לא הוגדרו שיתופים לנכס זה." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>משתמש</TableHead>
                    <TableHead>הרשאה</TableHead>
                    <TableHead>נוצר</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {shares.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell>
                        <div>{row.shared_with_name}</div>
                        <div className="text-xs text-muted-foreground">{row.shared_with_email}</div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">{PERMISSION_LABELS[row.permission_level]}</Badge>
                      </TableCell>
                      <TableCell>{formatShortDate(row.created_at)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {effectiveTab === 'finance' && (
        <Card>
          <CardHeader>
            <CardTitle>כספים</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {access.canViewFinanceLedger ? (
              <>
                <p className="text-sm text-muted-foreground">
                  כרטסת פיננסית — מוצגת רק עם הרשאת עסק מפורשת ודגל מוצר פעיל. פעולות עריכה במרחב הברוקר בלבד.
                </p>
                <PropertyFinancePanel propertyId={property.id} />
              </>
            ) : (
              <EmptyState
                icon={Lock}
                title="נתונים פיננסיים מוגבלים"
                description={
                  access.viewMode === 'platform_inspect'
                    ? 'צפיית פלטפורמה: סיכום הכנסה חודשית בלבד בסקירה. כרטסת מלאה דורשת בעלות/שיתוף עריכה והפעלת Finance Ledger — ללא חריגת עריכה לאדמין.'
                    : 'אין הרשאת כרטסת: יש לפתוח מרחב ניהול עסקי עם הרשאת edit/admin ודגל Finance Ledger פעיל.'
                }
                actionLabel={access.canOpenBusinessWorkspace ? 'פתיחת מרחב עסקי' : undefined}
                onAction={
                  access.canOpenBusinessWorkspace
                    ? () => navigate(`/broker/properties/${property.id}`)
                    : undefined
                }
              />
            )}
            {access.canViewOccupancySummary && (
              <p className="text-xs text-muted-foreground">
                סיכום תפוסה: {property.occupiedUnits}/{property.totalUnits} יחידות (
                {UNIT_STATUS_LABELS.occupied} וכו׳ — ללא פירוט תשלומים).
              </p>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}