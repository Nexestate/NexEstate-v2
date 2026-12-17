import { AlertCircle, Building2, RefreshCw } from 'lucide-react';
import { EmptyState } from '../../components/ui/EmptyState';
import { Link } from 'react-router-dom';
import { PageHeader } from '../../components/ui/PageHeader';
import { PageLoader } from '../../components/ui/PageLoader';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { FilterBar } from '../../components/ui/FilterBar';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../components/ui/Table';
import { fetchProperties } from '../../lib/services';
import { PROPERTY_KIND_LABELS } from '../../lib/constants';
import { formatCurrency, getOccupancyPercent } from '../../lib/utils';
import { useAsyncData } from '../../hooks/useAsyncData';
import { useMemo, useState } from 'react';
import type { PropertyKind } from '../../types';

function hebrewPropertyCount(n: number): string {
  if (n === 1) return 'נכס אחד';
  return `${n} נכסים`;
}

export function AdminPropertiesPage() {
  const [search, setSearch] = useState('');
  const { data: properties, loading, error, reload } = useAsyncData(() => fetchProperties(), []);

  const filtered = useMemo(
    () => properties?.filter((p) => p.title.includes(search) || p.city.includes(search)) ?? [],
    [properties, search],
  );

  if (loading) return <PageLoader />;

  return (
    <div className="space-y-6" dir="rtl">
      <PageHeader
        title="ניהול נכסים"
        description={hebrewPropertyCount(filtered.length)}
        action={
          <Button variant="outline" size="sm" onClick={() => void reload()}>
            <RefreshCw className="h-4 w-4" />
            רענון
          </Button>
        }
      />
      {error && (
        <EmptyState icon={AlertCircle} title="שגיאה בטעינת נכסים" description={error} actionLabel="נסה שוב" onAction={reload} />
      )}
      {!error && (
      <>
      <FilterBar search={search} onSearchChange={setSearch} placeholder="חיפוש נכס..." />
      {filtered.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="לא נמצאו נכסים"
          description={search ? 'נסו מילות חיפוש אחרות או נקו את הסינון.' : 'אין נכסים במערכת להצגה.'}
          actionLabel={search ? 'ניקוי חיפוש' : undefined}
          onAction={search ? () => setSearch('') : undefined}
        />
      ) : (
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>נכס</TableHead>
            <TableHead>עיר</TableHead>
            <TableHead>יחידות</TableHead>
            <TableHead>תפוסה</TableHead>
            <TableHead>הכנסה</TableHead>
            <TableHead>סוג</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {filtered.map((p) => (
            <TableRow key={p.id} className="cursor-pointer hover:bg-muted/40">
              <TableCell>
                <Link
                  to={`/admin/properties/${p.id}`}
                  className="flex items-center gap-2 font-medium hover:text-primary"
                >
                  <Building2 className="h-4 w-4 text-primary" />
                  {p.title}
                </Link>
              </TableCell>
              <TableCell>{p.city}</TableCell>
              <TableCell>{p.totalUnits}</TableCell>
              <TableCell>
                <Badge variant="success">
                  {getOccupancyPercent(p.occupiedUnits, p.totalUnits)}%
                </Badge>
              </TableCell>
              <TableCell>{formatCurrency(p.monthlyIncome)}</TableCell>
              <TableCell>
                <Badge variant="outline">
                  {PROPERTY_KIND_LABELS[p.kind as PropertyKind] ?? p.kind}
                </Badge>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      )}

      <div className="flex flex-wrap gap-3">
        <Link to="/admin/pending"><Button variant="outline">ממתינים לאישור</Button></Link>
        <Link to="/admin/shares"><Button variant="outline">שיתופי נכסים</Button></Link>
        <Link to="/admin/import"><Button variant="outline">ייבוא עסקאות</Button></Link>
      </div>
      </>
      )}
    </div>  );
}
