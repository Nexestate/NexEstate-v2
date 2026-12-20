import { Building2, DoorOpen, Layers, Link2, Plus } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BrokerWorkspaceShell } from '../../components/broker/BrokerWorkspaceShell';
import { ManagedPropertyCard } from '../../components/broker/ManagedPropertyCard';
import { StatCard, StatCardGrid } from '../../components/dashboard/StatCard';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { useSetPageHeader } from '../../contexts/PageHeaderContext';
import { useQuickAdd } from '../../contexts/QuickAddContext';
import { useAuth } from '../../contexts/AuthContext';
import { useRentDisplay } from '../../contexts/RentDisplayContext';
import { useBrokerActiveLeases } from '../../hooks/useBrokerActiveLeases';
import { useEntityCreated } from '../../hooks/useEntityCreated';
import { fetchProperties, fetchProperty } from '../../lib/services';
import { fetchSharedWithUser } from '../../lib/services/sharedPropertiesService';
import { getOccupancyPercent } from '../../lib/utils';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../components/ui/Table';
import type { PropertyWithUnits } from '../../types/domain';

export function PropertiesPage() {
  useSetPageHeader('נכסים מנוהלים', 'מרכז הניהול התפעולי — יחידות, שוכרים, חוזים ותשלומים בתוך כל נכס');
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

  const portfolio = useMemo(() => {
    const totalUnits = properties.reduce((s, p) => s + p.totalUnits, 0);
    const occupied = properties.reduce((s, p) => s + p.occupiedUnits, 0);
    return {
      totalUnits,
      occupied,
      occupancy: getOccupancyPercent(occupied, totalUnits),
    };
  }, [properties]);

  const listContent =
    properties.length > 0 ? (
      <>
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

        {filtered.length === 0 ? (
          <p className="py-12 text-center text-muted-foreground">לא נמצאו נכסים התואמים לחיפוש</p>
        ) : null}
      </>
    ) : null;

  return (
    <BrokerWorkspaceShell
      scope="global"
      pageHeader={{
        title: 'נכסים מנוהלים',
        titleEn: 'Properties',
        description: 'מרכז הניהול התפעולי — יחידות, שוכרים, חוזים ותשלומים בתוך כל נכס',
      }}
      loading={loading}
      actions={
        <>
          <Badge variant="primary">{properties.length} נכסים</Badge>
          {!isSharedOnlyRole ? (
            <Button onClick={() => openQuickAdd('property')}>
              <Plus className="h-4 w-4" />
              נכס חדש
            </Button>
          ) : null}
        </>
      }
      kpis={
        !isSharedOnlyRole && !loading ? (
          <StatCardGrid className="sm:grid-cols-3">
            <StatCard label="נכסים" value={properties.length} icon={Building2} color="#3b82f6" loading={loading} to="/broker/properties" />
            <StatCard
              label="תפוסה ממוצעת"
              value={`${portfolio.occupancy}%`}
              subtitle={`${portfolio.occupied}/${portfolio.totalUnits} יחידות`}
              icon={DoorOpen}
              color="#14b8a6"
              loading={loading}
              to="/broker/units?unitStatus=occupied"
            />
            <StatCard label="יחידות בתיק" value={portfolio.totalUnits} icon={Layers} color="#8b5cf6" loading={loading} to="/broker/units" />
          </StatCardGrid>
        ) : null
      }
      search={search}
      onSearchChange={setSearch}
      searchPlaceholder="חיפוש לפי שם נכס, עיר או כתובת..."
      showViewToggle={properties.length > 0}
      viewMode={view}
      onViewModeChange={setView}
      footer={
        properties.length > 0 ? (
          <div className="flex flex-wrap items-center justify-center gap-2 border-t border-border/60 pt-4 text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <Link2 className="h-3.5 w-3.5" aria-hidden />
              תצוגה מרוכזת:
            </span>
            <Link to="/broker/units" className="text-primary hover:underline">
              יחידות
            </Link>
            <span>·</span>
            <Link to="/broker/tenants" className="text-primary hover:underline">
              שוכרים
            </Link>
            <span>·</span>
            <Link to="/broker/leases" className="text-primary hover:underline">
              חוזים
            </Link>
            <span>·</span>
            <Link to="/broker/payments" className="text-primary hover:underline">
              תשלומים
            </Link>
            <span>·</span>
            <Link to="/broker/documents" className="text-primary hover:underline">
              מסמכים
            </Link>
          </div>
        ) : null
      }
      empty={
        properties.length === 0
          ? {
              icon: Building2,
              title: isSharedOnlyRole ? 'אין נכסים משותפים' : 'אין נכסים מנוהלים',
              description: isSharedOnlyRole
                ? 'בקש מהמזמין לשלוח הזמנה מחדש, או התנתק והתחבר שוב לאחר אישור ההזמנה.'
                : 'הוסף נכס ראשון כדי להתחיל לנהל יחידות, שוכרים וחוזים.',
              actionLabel: isSharedOnlyRole ? undefined : 'נכס חדש',
              onAction: isSharedOnlyRole ? undefined : () => openQuickAdd('property'),
            }
          : null
      }
    >
      {listContent}
    </BrokerWorkspaceShell>
  );
}