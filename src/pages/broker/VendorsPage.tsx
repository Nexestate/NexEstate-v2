import { Phone, Plus, Star, Wrench } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BrokerWorkspaceShell } from '../../components/broker/BrokerWorkspaceShell';
import { GlobalPortfolioBanner } from '../../components/broker/GlobalPortfolioBanner';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardContent } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { useSetPageHeader } from '../../contexts/PageHeaderContext';
import { useAuth } from '../../contexts/AuthContext';
import { useVendorsList } from '../../hooks/useVendorsList';
import { createVendorForSession } from '../../lib/services/serviceRequestsService';
import { fetchTasks } from '../../lib/services';
import { formatBusinessDate } from '../../lib/datetimeIl';
import {
  preventiveRemindersFromTasks,
  type PreventiveReminder,
} from '../../lib/maintenance/preventiveReminders';

export function VendorsPage() {
  const { user } = useAuth();
  const { vendors, source, loading, error, reload } = useVendorsList(user?.id);
  const isDemoSource = source === 'dev';
  const [name, setName] = useState('');
  const [trade, setTrade] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [reminders, setReminders] = useState<PreventiveReminder[]>([]);

  useEffect(() => {
    if (!user?.id) return;
    void fetchTasks(user.id)
      .then((tasks) => setReminders(preventiveRemindersFromTasks(tasks)))
      .catch(() => setReminders([]));
  }, [user?.id]);

  useSetPageHeader(
    'ספקי תחזוקה',
    isDemoSource ? 'רשימת הדגמה — ללא סנכרון לשרת' : 'ספקים מהמערכת',
  );

  async function handleCreate() {
    if (!user?.id || !name.trim()) return;
    setSaving(true);
    setSaveError(null);
    try {
      await createVendorForSession({ userId: user.id, name, trade, phone });
      setName('');
      setTrade('');
      setPhone('');
      await reload();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'שמירת הספק נכשלה');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="workspace-page-stack" dir="rtl" data-testid="vendors-page">
      <GlobalPortfolioBanner moduleLabel="ספקים" globalPath="/broker/vendors" />
      <BrokerWorkspaceShell
        scope="global"
        scopeDescription={
          isDemoSource ? 'ספקים שמורים לדוגמה במצב הדגמה' : 'ספקים שמורים בחשבון הניהול'
        }
        loading={loading}
        filters={null}
        actions={
          <Link
            to="/broker/properties"
            className="inline-flex min-h-10 h-10 items-center justify-center rounded-xl border border-border px-3 text-sm hover:bg-muted"
          >
            חזרה לנכסים
          </Link>
        }
        kpis={null}
      >
        <Card>
          <CardContent className="space-y-2 pt-6">
            <p className="text-sm font-semibold">תחזוקה מונעת</p>
            {reminders.length === 0 ? (
              <p className="text-sm text-muted-foreground">אין משימות תחזוקה פתוחות בטווח ההרשאה.</p>
            ) : (
              reminders.map((row) => (
                <Link
                  key={row.id}
                  to={row.to}
                  className="flex items-center justify-between rounded-xl border border-border px-3 py-2 text-sm hover:bg-muted"
                >
                  <span>{row.title}</span>
                  <span className="text-xs text-muted-foreground">
                    {row.dueDate ? formatBusinessDate(row.dueDate) : 'ללא מועד'}
                  </span>
                </Link>
              ))
            )}
          </CardContent>
        </Card>
        {error ? (
          <p className="rounded-xl border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive">
            לא ניתן לטעון ספקים. {error}
          </p>
        ) : null}
        {isDemoSource ? (
          <p className="rounded-xl border border-dashed border-warning/40 bg-warning/5 px-4 py-3 text-sm text-meta">
            מצב הדגמה — אין יצירת ספק בשרת.
          </p>
        ) : (
          <Card>
            <CardContent className="grid gap-3 pt-6 sm:grid-cols-4">
              <input
                className="min-h-10 rounded-xl border border-border bg-background px-3 text-sm"
                placeholder="שם הספק"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <input
                className="min-h-10 rounded-xl border border-border bg-background px-3 text-sm"
                placeholder="תחום"
                value={trade}
                onChange={(e) => setTrade(e.target.value)}
              />
              <input
                className="min-h-10 rounded-xl border border-border bg-background px-3 text-sm"
                placeholder="טלפון"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
              <Button type="button" disabled={!name.trim() || saving} onClick={() => void handleCreate()}>
                <Plus className="ms-1 h-4 w-4" />
                הוספת ספק
              </Button>
              {saveError ? <p className="sm:col-span-4 text-sm text-destructive">{saveError}</p> : null}
            </CardContent>
          </Card>
        )}
        {vendors.length === 0 && !loading ? (
          <EmptyState
            icon={Wrench}
            title="אין ספקים להצגה"
            description={isDemoSource ? 'אין נתוני הדגמה לספקים.' : 'הוסיפו ספק כדי לשייך אותו לקריאות שירות.'}
          />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {vendors.map((vendor) => (
              <li key={vendor.id}>
                <Card className="h-full transition-colors hover:border-primary/40">
                  <CardContent className="space-y-3 pt-6">
                    <div className="flex items-start justify-between gap-2">
                      <VendorIcon />
                      <Badge variant="outline">{vendor.trade}</Badge>
                    </div>
                    <p className="text-lg font-semibold">{vendor.name}</p>
                    <p className="flex items-center gap-2 text-sm text-meta">
                      <Phone className="h-4 w-4" aria-hidden />
                      {vendor.phone}
                    </p>
                    <p className="flex items-center gap-1 text-sm">
                      <Star className="h-4 w-4 text-warning" aria-hidden />
                      <span className="tabular-nums font-medium">{vendor.rating.toFixed(1)}</span>
                      <span className="text-meta">{isDemoSource ? 'דירוג להדגמה' : 'דירוג'}</span>
                    </p>
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </BrokerWorkspaceShell>
    </div>
  );
}

function VendorIcon() {
  return (
    <div className="grid h-10 w-10 place-items-center rounded-xl bg-primary/10 text-primary">
      <Wrench className="h-5 w-5" />
    </div>
  );
}
