import { FileCheck, FileWarning, FolderOpen } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { documentsFilterHref } from '../../lib/workspaceFilterParams';
import { BrokerWorkspaceShell } from './BrokerWorkspaceShell';
import { EntityLinkButton } from './EntityLinkButton';
import { StatCard, StatCardGrid } from '../dashboard/StatCard';
import { KpiActiveFilterBar } from '../dashboard/KpiActiveFilterBar';
import { applyKpiFilter } from '../../lib/kpiDrillDown';
import { Badge } from '../ui/Badge';
import { EmptyState } from '../ui/EmptyState';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../ui/Table';
import { useAuth } from '../../contexts/AuthContext';
import { useEntityDetail } from '../../contexts/EntityDetailContext';
import { requirementsForTenantType, tenantsNeedingDocuments } from '../../lib/propertyWorkspace';
import { fetchTenantsForProperties } from '../../lib/services';
import { documentsForTenant } from '../../lib/services/tenantDocumentsService';
import type { Tenant } from '../../types/domain';

export function PropertyDocumentsSection({ propertyId }: { propertyId: string }) {
  const { user } = useAuth();
  const { openTenant } = useEntityDetail();
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [searchParams, setSearchParams] = useSearchParams();
  const onlyMissing = searchParams.get('docsFilter') === 'missing';

  const setOnlyMissing = (missing: boolean) => {
    applyKpiFilter(() => {
      const next = new URLSearchParams(searchParams);
      if (missing) next.set('docsFilter', 'missing');
      else next.delete('docsFilter');
      setSearchParams(next, { replace: true });
    });
  };

  const load = useCallback(() => {
    if (!user?.id) return;
    setLoading(true);
    fetchTenantsForProperties([propertyId], user.id)
      .then(setTenants)
      .finally(() => setLoading(false));
  }, [propertyId, user?.id]);

  useEffect(() => {
    load();
  }, [load]);

  const needing = useMemo(() => new Set(tenantsNeedingDocuments(tenants).map((t) => t.id)), [tenants]);

  const rows = useMemo(() => {
    return tenants
      .filter((t) => {
        if (onlyMissing && !needing.has(t.id)) return false;
        const q = search.trim();
        if (!q) return true;
        return t.full_name.includes(q) || (t.phone?.includes(q) ?? false);
      })
      .map((t) => {
        const reqs = requirementsForTenantType(t.tenant_type ?? 'sole_proprietor');
        const files = documentsForTenant(t);
        const uploaded = new Set(files.map((f) => f.requirement_id));
        const missing = reqs.filter((r) => !uploaded.has(r.id));
        return { tenant: t, reqs, missing };
      });
  }, [tenants, search, onlyMissing, needing]);

  const completeCount = tenants.filter((t) => !needing.has(t.id)).length;

  const table =
    rows.length > 0 ? (
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>שוכר</TableHead>
            <TableHead>מסמכים</TableHead>
            <TableHead>סטטוס</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(({ tenant, reqs, missing }) => (
            <TableRow key={tenant.id}>
              <TableCell className="font-medium">
                <EntityLinkButton onClick={() => openTenant(tenant)}>{tenant.full_name}</EntityLinkButton>
              </TableCell>
              <TableCell className="text-sm text-muted-foreground">
                {reqs.length - missing.length}/{reqs.length} הושלמו
              </TableCell>
              <TableCell>
                {missing.length === 0 ? (
                  <Badge variant="success">מלא</Badge>
                ) : (
                  <Badge variant="warning">חסר {missing.length}</Badge>
                )}
              </TableCell>
              <TableCell>
                <EntityLinkButton onClick={() => openTenant(tenant)}>פתח שוכר</EntityLinkButton>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    ) : tenants.length > 0 ? (
      <EmptyState icon={FolderOpen} title="אין רשומות" description="אין שוכרים תואמים לסינון הנוכחי" />
    ) : null;

  return (
    <BrokerWorkspaceShell
      scope="property"
      scopeDescription="מסמכי שוכרים בנכס זה בלבד"
      scopeLinks={{
        propertyId,
        allItemsHref: '/broker/documents',
        allItemsLabel: 'כספת מסמכים — כל הנכסים',
      }}
      loading={loading}
      kpis={
        !loading ? (
          <StatCardGrid className="sm:grid-cols-3">
            <StatCard label="שוכרים בנכס" value={tenants.length} icon={FolderOpen} color="#3b82f6" loading={loading} to={documentsFilterHref({ propertyId })} />
            <StatCard
              label="תיק מלא"
              value={completeCount}
              icon={FileCheck}
              color="#10b981"
              loading={loading}
              active={!onlyMissing}
              onClick={() => setOnlyMissing(false)}
            />
            <StatCard
              label="חסרים מסמכים"
              value={needing.size}
              icon={FileWarning}
              color="#f59e0b"
              loading={loading}
              active={onlyMissing}
              onClick={() => setOnlyMissing(!onlyMissing)}
            />
          </StatCardGrid>
        ) : null
      }
      search={search}
      onSearchChange={setSearch}
      searchPlaceholder="חיפוש שוכר..."
      filters={
        <button
          type="button"
          className={`rounded-lg border px-3 py-2 text-sm ${onlyMissing ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground'}`}
          onClick={() => {
            const next = new URLSearchParams(searchParams);
            if (onlyMissing) next.delete('docsFilter');
            else next.set('docsFilter', 'missing');
            setSearchParams(next, { replace: true });
          }}
        >
          מסמכים חסרים בלבד
        </button>
      }
      empty={
        tenants.length === 0
          ? {
              icon: FolderOpen,
              title: 'אין שוכרים בנכס',
              description: 'לאחר הוספת שוכרים תוכלו לנהל כאן את המסמכים הנדרשים.',
            }
          : null
      }
      footer={
        <p className="text-center text-xs text-muted-foreground">
          <Link to="/broker/documents" className="text-primary hover:underline">
            מעבר לכספת הגלובלית
          </Link>
        </p>
      }
    >
      {onlyMissing ? (
        <KpiActiveFilterBar label="רק שוכרים עם מסמכים חסרים" onClear={() => setOnlyMissing(false)} className="mb-2" />
      ) : null}
      {table}
    </BrokerWorkspaceShell>
  );
}