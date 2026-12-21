import { Building2, Phone, User } from 'lucide-react';
import { DirectionalChevron } from '../ui/DirectionalIcon';
import { Link } from 'react-router-dom';
import { EntityLinkButton } from './EntityLinkButton';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../ui/Table';
import { daysUntilDate } from '../../lib/brokerDashboardInsights';
import { formatBusinessDate } from '../../lib/datetimeIl';
import {
  TENANT_LIFECYCLE_LABELS,
  type TenantListRow,
  type TenantSortKey,
} from '../../lib/tenantListViewModel';
import { formatTenantPropertyLabel } from '../../lib/tenantListAggregation';
import { formatCurrency } from '../../lib/utils';
import { leaseImportHref } from '../../lib/aiLease/leaseImportEntry';
import type { Tenant } from '../../types/domain';
import { TENANT_TYPE_LABELS } from '../../types/domain';

const LIFECYCLE_VARIANT: Record<string, 'success' | 'warning' | 'outline' | 'destructive'> = {
  active: 'success',
  ending: 'warning',
  ended: 'outline',
  no_lease: 'outline',
};

function formatDate(date: string) {
  return formatBusinessDate(date);
}

function tenantDisplayName(t: Tenant): string {
  if (t.tenant_type === 'company' && t.company_name?.trim()) return t.company_name.trim();
  return t.full_name;
}

function unitLabels(row: TenantListRow): string {
  const nums = row.tenant.unit_numbers?.length
    ? row.tenant.unit_numbers
    : row.tenant.unit_number
      ? [row.tenant.unit_number]
      : [];
  if (nums.length) return nums.map((n) => `יח׳ ${n}`).join(' · ');
  return '—';
}

type TenantCrmTableProps = {
  rows: TenantListRow[];
  modeLabel: string;
  propertyId?: string;
  openId: string | null;
  sortKey: TenantSortKey;
  onSortKeyChange: (key: TenantSortKey) => void;
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onOpenTenant: (tenant: Tenant) => void;
  onOpenUnit: (propertyId: string, unitId: string) => void;
};

const SORT_OPTIONS: { id: TenantSortKey; label: string }[] = [
  { id: 'name', label: 'שם' },
  { id: 'rent', label: 'דמי שכירות' },
  { id: 'lease_end', label: 'סיום חוזה' },
  { id: 'status', label: 'מחזור' },
];

export function TenantCrmTable({
  rows,
  modeLabel,
  propertyId,
  openId,
  sortKey,
  onSortKeyChange,
  page,
  pageSize,
  onPageChange,
  onOpenTenant,
  onOpenUnit,
}: TenantCrmTableProps) {
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const slice = rows.slice((safePage - 1) * pageSize, safePage * pageSize);

  const sortHeader = (key: TenantSortKey, label: string) => (
    <button
      type="button"
      className={`text-start font-bold transition-colors hover:text-primary ${sortKey === key ? 'text-primary' : ''}`}
      onClick={() => onSortKeyChange(key)}
    >
      {label}
    </button>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
        <span>
          {rows.length} שוכרים · עמוד {safePage} מתוך {totalPages}
        </span>
        <label className="flex items-center gap-2">
          מיון:
          <select
            className="rounded-lg border border-border bg-card px-2 py-1.5 text-foreground"
            value={sortKey}
            onChange={(e) => onSortKeyChange(e.target.value as TenantSortKey)}
          >
            {SORT_OPTIONS.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="space-y-3 md:hidden">
        {slice.map((row) => (
          <div
            key={row.tenant.id}
            role="button"
            tabIndex={0}
            className="elevation-card cursor-pointer rounded-2xl border border-border/90 bg-card p-4"
            onClick={() => onOpenTenant(row.tenant)}
          >
            <div className="mb-2 flex items-start justify-between gap-2">
              <div>
                <p className="font-semibold">{tenantDisplayName(row.tenant)}</p>
                {row.tenant.tenant_type && (
                  <p className="text-meta text-xs">{TENANT_TYPE_LABELS[row.tenant.tenant_type]}</p>
                )}
              </div>
              <Badge variant={LIFECYCLE_VARIANT[row.lifecycle] ?? 'outline'}>
                {TENANT_LIFECYCLE_LABELS[row.lifecycle]}
              </Badge>
            </div>
            {row.monthlyRentDisplay > 0 && (
              <p className="text-lg font-bold text-primary">
                {formatCurrency(row.monthlyRentDisplay)}
                <span className="text-meta ms-1 text-xs font-normal">({modeLabel})</span>
              </p>
            )}
            <p className="text-meta mt-1 text-sm">{unitLabels(row)}</p>
            {row.nearestEndDate && (
              <p className="text-meta mt-1 text-xs">סיום חוזה: {formatDate(row.nearestEndDate)}</p>
            )}
            {row.activeLeases[0] ? (
              <Link
                to={leaseImportHref({
                  annexFor: row.activeLeases[0].id,
                  tenantId: row.activeLeases[0].tenant_id,
                  propertyId: row.activeLeases[0].property_id,
                })}
                className="mt-2 inline-flex text-sm text-primary hover:underline"
                onClick={(event) => event.stopPropagation()}
              >
                העלאת נספח
              </Link>
            ) : null}
          </div>
        ))}
      </div>

      <div className="hidden md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{sortHeader('name', 'שם / חברה')}</TableHead>
              <TableHead>סוג</TableHead>
              <TableHead>מחזור / חוזה</TableHead>
              {!propertyId && <TableHead>נכס</TableHead>}
              <TableHead>יחידות</TableHead>
              <TableHead>טלפון</TableHead>
              <TableHead>אימייל</TableHead>
              <TableHead className="text-end">{sortHeader('rent', `דמי שכירות (${modeLabel})`)}</TableHead>
              <TableHead>{sortHeader('lease_end', 'סיום חוזה')}</TableHead>
              <TableHead className="text-center">חוזים פעילים</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {slice.map((row) => (
              <TableRow
                key={row.tenant.id}
                className={`cursor-pointer ${openId === row.tenant.id ? 'bg-primary/5 ring-1 ring-primary/30' : ''}`}
                onClick={() => onOpenTenant(row.tenant)}
              >
                <TableCell className="font-medium">
                  <div className="flex items-center gap-2">
                    <User className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <div>
                      <p>{tenantDisplayName(row.tenant)}</p>
                      {row.tenant.contact_name && row.tenant.tenant_type === 'company' && (
                        <p className="text-meta text-xs">{row.tenant.contact_name}</p>
                      )}
                    </div>
                  </div>
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {row.tenant.tenant_type ? TENANT_TYPE_LABELS[row.tenant.tenant_type] : '—'}
                </TableCell>
                <TableCell>
                  <div className="flex flex-col gap-1">
                    <Badge variant={LIFECYCLE_VARIANT[row.lifecycle] ?? 'outline'}>
                      {TENANT_LIFECYCLE_LABELS[row.lifecycle]}
                    </Badge>
                    {row.nearestEndDate && daysUntilDate(row.nearestEndDate) < 0 && (
                      <span className="text-xs text-destructive">תאריך סיום עבר — חוזה עדיין פעיל ב-DB</span>
                    )}
                  </div>
                </TableCell>
                {!propertyId && (
                  <TableCell>
                    {row.tenant.property_id ? (
                      <Link
                        to={`/broker/properties/${row.tenant.property_id}?tab=tenants`}
                        className="text-link inline-flex items-center gap-1 hover:underline"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Building2 className="h-3.5 w-3.5" />
                        {formatTenantPropertyLabel(row.tenant) ?? '—'}
                      </Link>
                    ) : (
                      formatTenantPropertyLabel(row.tenant) ?? '—'
                    )}
                  </TableCell>
                )}
                <TableCell>
                  {row.tenant.unit_id && row.tenant.property_id ? (
                    <EntityLinkButton
                      onClick={() => void onOpenUnit(row.tenant.property_id!, row.tenant.unit_id!)}
                    >
                      {unitLabels(row)}
                    </EntityLinkButton>
                  ) : (
                    unitLabels(row)
                  )}
                </TableCell>
                <TableCell>
                  {row.tenant.phone ? (
                    <a
                      href={`tel:${row.tenant.phone}`}
                      className="text-link inline-flex items-center gap-1 whitespace-nowrap dir-ltr hover:underline"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Phone className="h-3.5 w-3.5" />
                      {row.tenant.phone}
                    </a>
                  ) : (
                    '—'
                  )}
                </TableCell>
                <TableCell className="max-w-[12rem] truncate text-muted-foreground">
                  {row.tenant.email ?? '—'}
                </TableCell>
                <TableCell className="text-end font-semibold text-primary">
                  {row.monthlyRentDisplay > 0 ? formatCurrency(row.monthlyRentDisplay) : '—'}
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {row.nearestEndDate ? formatDate(row.nearestEndDate) : '—'}
                </TableCell>
                <TableCell className="text-center">{row.activeLeaseCount || '—'}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={safePage <= 1}
            onClick={() => onPageChange(safePage - 1)}
          >
            <DirectionalChevron direction="back" className="h-4 w-4" />
            הקודם
          </Button>
          <span className="text-sm text-muted-foreground">
            {safePage} / {totalPages}
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(safePage + 1)}
          >
            הבא
            <DirectionalChevron direction="forward" className="h-4 w-4" />
          </Button>
        </div>
      )}
    </div>
  );
}