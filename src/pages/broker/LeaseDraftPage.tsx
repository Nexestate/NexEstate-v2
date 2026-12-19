import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSetPageHeader } from '../../contexts/PageHeaderContext';
import { useAuth } from '../../contexts/AuthContext';
import { Button } from '../../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { FileText } from 'lucide-react';
import { fetchLeases } from '../../lib/services';
import { buildLeaseDraftText, type LeaseDraftKind } from '../../lib/leaseDraftTemplate';
import { RentChangeCalculator } from '../../components/broker/RentChangeCalculator';
import type { Lease } from '../../types/domain';

export function LeaseDraftPage() {
  useSetPageHeader('טיוטת חוזה', 'מילוי מתבנית לפי נתוני החוזה השמור, בלי עדכון אוטומטי');
  const { user } = useAuth();
  const [leases, setLeases] = useState<Lease[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [kind, setKind] = useState<LeaseDraftKind>('renewal');
  const [newEndDate, setNewEndDate] = useState('');
  const [newMonthlyRent, setNewMonthlyRent] = useState('');
  const [notes, setNotes] = useState('');
  const [edited, setEdited] = useState<string | null>(null);
  const [approved, setApproved] = useState(false);

  useEffect(() => {
    if (!user?.id) return;
    void fetchLeases(user.id).then((rows) => {
      setLeases(rows);
      setSelectedId((current) => current || rows[0]?.id || '');
    });
  }, [user?.id]);

  const selected = leases.find((lease) => lease.id === selectedId) ?? null;
  const generated = useMemo(
    () =>
      selected
        ? buildLeaseDraftText(selected, kind, {
            newEndDate: newEndDate || undefined,
            newMonthlyRent: newMonthlyRent ? Number(newMonthlyRent) : null,
            notes: notes || undefined,
          })
        : '',
    [kind, newEndDate, newMonthlyRent, notes, selected],
  );
  const draft = edited ?? generated;

  if (leases.length === 0) {
    return <EmptyState icon={FileText} title="אין חוזים להפקה" description="לא נמצאו חוזים בטווח ההרשאה." />;
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>בחירת חוזה והכנת נספח</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <SearchableSelect
            label="חוזה"
            value={selectedId}
            options={leases.map((lease) => ({
              id: lease.id,
              title: `${lease.property_title ?? 'נכס'} · ${lease.tenant_name ?? 'שוכר'}`,
              subtitle: `${lease.start_date} – ${lease.end_date}`,
              keywords: [lease.tenant_name, lease.property_title, lease.unit_number],
            }))}
            onChange={(id) => {
              if (!id) return;
              setSelectedId(id);
              setEdited(null);
              setApproved(false);
            }}
          />
          <select
            className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm"
            value={kind}
            onChange={(event) => {
              setKind(event.target.value as LeaseDraftKind);
              setEdited(null);
              setApproved(false);
            }}
            aria-label="סוג מסמך"
          >
            <option value="lease">חוזה שכירות</option>
            <option value="renewal">הארכת חוזה</option>
            <option value="annex">נספח</option>
          </select>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="text-sm">
              סיום מוצע
              <input
                className="mt-1 h-11 w-full rounded-lg border border-border bg-background px-3"
                value={newEndDate}
                onChange={(e) => {
                  setNewEndDate(e.target.value);
                  setEdited(null);
                }}
                placeholder="YYYY-MM-DD"
              />
            </label>
            <label className="text-sm">
              שכירות מוצעת
              <input
                className="mt-1 h-11 w-full rounded-lg border border-border bg-background px-3"
                value={newMonthlyRent}
                onChange={(e) => {
                  setNewMonthlyRent(e.target.value);
                  setEdited(null);
                }}
              />
            </label>
          </div>
          {selected ? (
            <RentChangeCalculator
              previousRent={selected.monthly_rent}
              previousIncludesVat={selected.monthly_rent_includes_vat ?? selected.include_vat}
              monthsInTerm={12}
              onResolvedRent={(rent) => {
                if (rent == null) return;
                setNewMonthlyRent(String(Math.round(rent)));
                setEdited(null);
                setApproved(false);
              }}
            />
          ) : null}
          <label className="block text-sm">
            שינויים מבוקשים
            <textarea
              className="mt-1 min-h-20 w-full rounded-lg border border-border bg-background px-3 py-2"
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                setEdited(null);
              }}
            />
          </label>
          <textarea
            className="min-h-64 w-full whitespace-pre-wrap rounded-xl border border-border bg-muted/40 p-4 text-sm leading-6"
            value={draft}
            onChange={(e) => {
              setEdited(e.target.value);
              setApproved(false);
            }}
          />
          <p className="text-sm text-muted-foreground">
            החוזה השמור לא משתנה. אין שליחה לחתימה או למייל עד אישור והרשאה.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={() => setApproved(true)}>
              אישור אנושי לטיוטה
            </Button>
            <Button
              type="button"
              disabled={!approved}
              onClick={() => {
                const blob = new Blob([draft], { type: 'text/plain;charset=utf-8' });
                const url = URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = url;
                link.download = `lease-draft-${selectedId}.txt`;
                link.click();
                URL.revokeObjectURL(url);
              }}
            >
              הורדת טיוטה
            </Button>
            <Link to="/broker/agreements" className="inline-flex items-center rounded-lg border border-border px-3 py-2 text-sm">
              מעבר לחתימות
            </Link>
          </div>
          {approved ? <p className="text-sm text-success">הטיוטה אושרה לצפייה והורדה. לא נשלח מסמך לחתימה.</p> : null}
        </CardContent>
      </Card>
    </div>
  );
}
