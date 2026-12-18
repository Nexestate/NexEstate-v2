import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSetPageHeader } from '../../contexts/PageHeaderContext';
import { useAuth } from '../../contexts/AuthContext';
import { Button } from '../../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { FileText } from 'lucide-react';
import { fetchLeases } from '../../lib/services';
import { buildLeaseDraftText, type LeaseDraftKind } from '../../lib/leaseDraftTemplate';
import type { Lease } from '../../types/domain';

export function LeaseDraftPage() {
  useSetPageHeader('טיוטת חוזה', 'מילוי מתבנית לפי נתוני החוזה השמור, בלי עדכון אוטומטי');
  const { user } = useAuth();
  const [leases, setLeases] = useState<Lease[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [kind, setKind] = useState<LeaseDraftKind>('lease');

  useEffect(() => {
    if (!user?.id) return;
    void fetchLeases(user.id).then((rows) => {
      setLeases(rows);
      setSelectedId((current) => current || rows[0]?.id || '');
    });
  }, [user?.id]);

  const selected = leases.find((lease) => lease.id === selectedId) ?? null;
  const draft = useMemo(() => (selected ? buildLeaseDraftText(selected, kind) : ''), [selected, kind]);

  if (leases.length === 0) {
    return <EmptyState icon={FileText} title="אין חוזים להפקה" description="לא נמצאו חוזים בטווח ההרשאה." />;
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>בחירת חוזה</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <select
            className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm"
            value={selectedId}
            onChange={(event) => setSelectedId(event.target.value)}
            aria-label="בחירת חוזה לטיוטה"
          >
            {leases.map((lease) => (
              <option key={lease.id} value={lease.id}>
                {(lease.property_title ?? 'נכס') + ' · ' + (lease.tenant_name ?? 'שוכר')}
              </option>
            ))}
          </select>
          <select
            className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm"
            value={kind}
            onChange={(event) => setKind(event.target.value as LeaseDraftKind)}
            aria-label="סוג מסמך"
          >
            <option value="lease">חוזה שכירות</option>
            <option value="renewal">הארכת חוזה</option>
            <option value="annex">נספח</option>
          </select>
          <pre className="whitespace-pre-wrap rounded-xl border border-border bg-muted/40 p-4 text-sm leading-6">
            {draft}
          </pre>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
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
        </CardContent>
      </Card>
    </div>
  );
}
