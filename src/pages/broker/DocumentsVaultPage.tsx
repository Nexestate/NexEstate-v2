import { FileCheck, FileWarning, FolderOpen } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { documentsFilterHref } from '../../lib/workspaceFilterParams';
import { BrokerWorkspaceShell } from '../../components/broker/BrokerWorkspaceShell';
import { GlobalPortfolioBanner } from '../../components/broker/GlobalPortfolioBanner';
import { EntityLinkButton } from '../../components/broker/EntityLinkButton';
import { StatCard, StatCardGrid } from '../../components/dashboard/StatCard';
import { KpiActiveFilterBar } from '../../components/dashboard/KpiActiveFilterBar';
import { applyKpiFilter } from '../../lib/kpiDrillDown';
import { Badge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../components/ui/Table';
import { useSetPageHeader } from '../../contexts/PageHeaderContext';
import { useAuth } from '../../contexts/AuthContext';
import { useEntityDetail } from '../../contexts/EntityDetailContext';
import { requirementsForTenantType, tenantsNeedingDocuments } from '../../lib/propertyWorkspace';
import { fetchAccessiblePropertyIds, fetchTenantsForProperties } from '../../lib/services';
import { documentsForTenant } from '../../lib/services/tenantDocumentsService';
import type { Tenant } from '../../types/domain';

export function DocumentsVaultPage() {
  useSetPageHeader('כספת מסמכים', 'מעקב מסמכים נדרשים לפי שוכר');
  const { user } = useAuth();
  const { openTenant } = useEntityDetail();
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [searchParams, setSearchParams] = useSearchParams();
  const onlyMissing = searchParams.get('onlyMissing') === '1';

  const setOnlyMissing = (missing: boolean) => {
    applyKpiFilter(() => {
      const next = new URLSearchParams(searchParams);
      if (missing) next.set('onlyMissing', '1');
      else next.delete('onlyMissing');
      setSearchParams(next, { replace: true });
    });
  };

  const load = useCallback(() => {
    if (!user?.id) return;
    setLoading(true);
    fetchAccessiblePropertyIds(user.id, user.role)
      .then((ids) => fetchTenantsForProperties(ids, user.id))
      .then(setTenants)
      .finally(() => setLoading(false));
  }, [user?.id, user?.role]);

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
        return (
          t.full_name.includes(q) ||
          (t.property_title?.includes(q) ?? false) ||
          (t.phone?.includes(q) ?? false)
        );
      })
      .map((t) => {
        const reqs = requirementsForTenantType(t.tenant_type ?? 'sole_proprietor');
        const files = documentsForTenant(t);
        const uploaded = new Set(files.map((f) => f.requirement_id));
        const missing = reqs.filter((r) => !uploaded.has(r.id));
        return { tenant: t, reqs, files, missing };
      });
  }, [tenants, search, onlyMissing, needing]);

  const completeCount = tenants.filter((t) => !needing.has(t.id)).length;

  const table =
    rows.length > 0 ? (
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>שוכר</TableHead>
            <TableHead>נכס</TableHead>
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
              <TableCell>
                {tenant.property_id ? (
                  <Link
                    to={`/broker/properties/${tenant.property_id}?tab=tenants&attention=docs`}
                    className="text-primary hover:underline"
                  >
                    {tenant.property_title ?? 'נכס'}
                  </Link>
                ) : (
                  '—'
                )}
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
      <EmptyState
        icon={FolderOpen}
        title="אין רשומות"
        description="אין שוכרים תואמים לסינון הנוכחי"
      />
    ) : null;

  return (
    <div className="space-y-4">
      <GlobalPortfolioBanner moduleLabel="מסמכים" globalPath="/broker/documents" />
    <BrokerWorkspaceShell
      scope="global"
      loading={loading}
      kpis={
        !loading ? (
          <StatCardGrid className="sm:grid-cols-2 lg:grid-cols-3">
            <StatCard label="שוכרים במעקב" value={tenants.length} icon={FolderOpen} color="#3b82f6" loading={loading} to={documentsFilterHref({})} />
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
      searchPlaceholder="חיפוש שוכר או נכס..."
      filters={
        <button
          type="button"
          className={`rounded-lg border px-3 py-2 text-sm ${onlyMissing ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground'}`}
          onClick={() => {
            const next = new URLSearchParams(searchParams);
            if (onlyMissing) next.delete('onlyMissing');
            else next.set('onlyMissing', '1');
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
              title: 'אין שוכרים במעקב',
              description: 'לאחר הוספת שוכרים בנכסים המורשים, ניתן לנהל כאן את המסמכים הנדרשים.',
            }
          : null
      }
    >
      {onlyMissing ? (
        <KpiActiveFilterBar label="רק שוכרים עם מסמכים חסרים" onClear={() => setOnlyMissing(false)} className="mb-2" />
      ) : null}
      {table}
    </BrokerWorkspaceShell>
    </div>
  );
}