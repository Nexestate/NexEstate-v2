import { LayoutGrid, List, Plus } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { FilterBar } from '../../components/ui/FilterBar';
import { useSetPageHeader } from '../../contexts/PageHeaderContext';
import { useQuickAdd } from '../../contexts/QuickAddContext';
import { useAuth } from '../../contexts/AuthContext';
import { useRentDisplay } from '../../contexts/RentDisplayContext';
import { useBrokerActiveLeases } from '../../hooks/useBrokerActiveLeases';
import { useEntityCreated } from '../../hooks/useEntityCreated';
import { fetchProperties, fetchProperty } from '../../lib/services';
import { fetchSharedWithUser } from '../../lib/services/sharedPropertiesService';
import { ManagedPropertyCard } from '../../components/broker/ManagedPropertyCard';
import { getOccupancyPercent } from '../../lib/utils';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../components/ui/Table';
import type { PropertyWithUnits } from '../../types/domain';

export function PropertiesPage() {
  useSetPageHeader('נכסים מנוהלים', 'תפוסה, הכנסה וסקירה מהירה');
  const { user } = useAuth();
  const { openQuickAdd } = useQuickAdd();
  const [properties, setProperties] = useState<PropertyWithUnits[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [view, setView] = useState<'cards' | 'table'>('cards');
  const isSharedOnlyRole = user?.role === 'partner' || user?.role === 'manager';
  const { leases } = useBrokerActiveLeases(isSharedOnlyRole ? undefined : user?.id);
  const navigate = useNavigate();
  const { formatPropertyIncome, modeLabel, showIncludingVat } = useRentDisplay();

  const load = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    try {
      if (isSharedOnlyRole) {
        const shared = await fetchSharedWithUser(user.id);
        const details = await Promise.all(
          shared.map(async (s) => {
            try {
              return await fetchProperty(s.id);
            } catch (err) {
              console.warn('[PropertiesPage] property load failed', s.id, err);
              return undefined;
            }
          }),
        );
        setProperties(details.filter((p): p is PropertyWithUnits => Boolean(p)));
      } else {
        const owned = await fetchProperties(user.id);
        const shared = await fetchSharedWithUser(user.id);
        const sharedIds = new Set(owned.map((p) => p.id));
        const extra = await Promise.all(
          shared.filter((s) => !sharedIds.has(s.id)).map((s) => fetchProperty(s.id)),
        );
        setProperties([...owned, ...extra.filter((p): p is PropertyWithUnits => Boolean(p))]);
      }
    } finally {
      setLoading(false);
    }
  }, [isSharedOnlyRole, user?.id]);

  useEffect(() => {
    load();
  }, [load]);

  useEntityCreated(['property', 'unit'], load);

  const filtered = useMemo(() => {
    const q = search.trim();
    if (!q) return properties;
    return properties.filter(
      (p) =>
        p.title.includes(q) ||
        p.city.includes(q) ||
        p.address.includes(q),
    );
  }, [properties, search]);

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold">{isSharedOnlyRole ? 'נכסים ששותפו' : 'נכסים מנוהלים'}</h2>
          <p className="text-sm text-muted-foreground">
            {isSharedOnlyRole
              ? 'נכסים ששותפו איתך לצפייה וניהול'
              : 'בחר נכס לצפייה ביחידות, שוכרים וחוזים'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="primary">{properties.length} נכסים</Badge>
          {!isSharedOnlyRole && (
            <Button onClick={() => openQuickAdd('property')}>
              <Plus className="h-4 w-4" />
              נכס חדש
            </Button>
          )}
        </div>
      </div>

      <FilterBar search={search} onSearchChange={setSearch} placeholder="חיפוש לפי שם נכס, עיר או כתובת...">
        <div className="flex gap-1 rounded-xl bg-muted p-1">
          <Button
            type="button"
            size="sm"
            variant={view === 'cards' ? 'default' : 'ghost'}
            onClick={() => setView('cards')}
            aria-label="תצוגת כרטיסים"
          >
            <LayoutGrid className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            size="sm"
            variant={view === 'table' ? 'default' : 'ghost'}
            onClick={() => setView('table')}
            aria-label="תצוגת טבלה"
          >
            <List className="h-4 w-4" />
          </Button>
        </div>
      </FilterBar>

      {view === 'cards' && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((property) => (
            <ManagedPropertyCard
              key={property.id}
              property={property}
              leases={leases}
              showIncludingVat={showIncludingVat}
              modeLabel={modeLabel}
              formatPropertyIncome={formatPropertyIncome}
            />
          ))}
        </div>
      )}

      {view === 'table' && (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>נכס</TableHead>
              <TableHead>עיר</TableHead>
              <TableHead>תפוסה</TableHead>
              <TableHead>יחידות</TableHead>
              <TableHead>הכנסה ({modeLabel})</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((property) => (
              <TableRow
                key={property.id}
                className="cursor-pointer"
                onClick={() => navigate(`/broker/properties/${property.id}`)}
              >
                <TableCell className="font-medium">
                  <Link to={`/broker/properties/${property.id}`} className="text-primary hover:underline">
                    {property.title}
                  </Link>
                </TableCell>
                <TableCell>{property.city}</TableCell>
                <TableCell>{getOccupancyPercent(property.occupiedUnits, property.totalUnits)}%</TableCell>
                <TableCell>
                  {property.occupiedUnits}/{property.totalUnits}
                </TableCell>
                <TableCell>
                  {formatPropertyIncome(
                    leases,
                    property.id,
                    property.monthlyIncome,
                    property.units,
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      {filtered.length === 0 && (
        <p className="py-12 text-center text-muted-foreground">
          {isSharedOnlyRole
            ? 'אין נכסים משותפים עדיין. בקש מהמזמין לשלוח הזמנה מחדש, או התנתק והתחבר שוב לאחר אישור ההזמנה.'
            : 'לא נמצאו נכסים התואמים לחיפוש'}
        </p>
      )}
    </div>
  );
}
