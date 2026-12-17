import { Pencil } from 'lucide-react';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../ui/Table';
import { useAuth } from '../../contexts/AuthContext';
import { useRentDisplay } from '../../contexts/RentDisplayContext';
import { useBrokerActiveLeases } from '../../hooks/useBrokerActiveLeases';
import type { PropertyUnit, PropertyWithUnits } from '../../types/domain';
import { UnitMarketingButton } from './UnitMarketingButton';
import { UNIT_STATUS_LABELS } from '../../types/domain';
import { EntityLinkButton } from './EntityLinkButton';
import { useEntityDetail } from '../../contexts/EntityDetailContext';
import { cn } from '../../lib/utils';

const STATUS_VARIANT: Record<string, 'success' | 'primary' | 'warning' | 'outline'> = {
  occupied: 'success',
  available: 'primary',
  maintenance: 'warning',
  reserved: 'outline',
};

interface ManagedUnitsTableProps {
  propertyId: string;
  property?: Pick<PropertyWithUnits, 'id' | 'title' | 'city' | 'address'>;
  units: PropertyUnit[];
  onEdit?: (unit: PropertyUnit) => void;
  highlightUnitId?: string | null;
  /** Admin drill-down: no entity drawers, marketing, or edit affordances. */
  readOnly?: boolean;
}

export function ManagedUnitsTable({
  propertyId,
  property: propertyMeta,
  units,
  onEdit,
  highlightUnitId,
  readOnly = false,
}: ManagedUnitsTableProps) {
  const propertySlice = propertyMeta ?? {
    id: propertyId,
    title: '',
    city: '',
    address: '',
  };
  const { user } = useAuth();
  const { leases } = useBrokerActiveLeases(user?.id);
  const { formatUnitRent, modeLabel } = useRentDisplay();
  const { openUnit, openTenantById, openLeaseById } = useEntityDetail();
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>יחידה</TableHead>
          <TableHead>שם</TableHead>
          <TableHead>שטח</TableHead>
          <TableHead>שכ&quot;ד ({modeLabel})</TableHead>
          <TableHead>סטטוס</TableHead>
          <TableHead>שוכר</TableHead>
          <TableHead>חוזה</TableHead>
          {!readOnly ? <TableHead className="min-w-[9rem]">שיווק</TableHead> : null}
          {onEdit && !readOnly ? <TableHead className="w-12" /> : null}
        </TableRow>
      </TableHeader>
      <TableBody>
        {units.map((unit) => (
          <TableRow
            key={unit.id}
            className={cn(
              highlightUnitId === unit.id ? 'bg-primary/5 ring-1 ring-primary/30' : '',
              !readOnly && 'cursor-pointer',
            )}
            onClick={
              readOnly
                ? undefined
                : () => openUnit({ ...unit, propertyTitle: unit.unit_number, property_id: propertyId })
            }
          >
            <TableCell className="font-medium">
              {unit.unit_number}
            </TableCell>
            <TableCell>{unit.unit_name ?? '—'}</TableCell>
            <TableCell>{unit.area_sqm ? `${unit.area_sqm} מ"ר` : '—'}</TableCell>
            <TableCell>{unit.monthly_rent ? formatUnitRent(unit, leases) : '—'}</TableCell>
            <TableCell>
              <Badge variant={STATUS_VARIANT[unit.unit_status] ?? 'outline'}>
                {UNIT_STATUS_LABELS[unit.unit_status]}
              </Badge>
            </TableCell>
            <TableCell>
              {unit.tenant_id ? (
                readOnly ? (
                  unit.tenant_name ?? '—'
                ) : (
                  <EntityLinkButton onClick={() => void openTenantById(unit.tenant_id!)}>
                    {unit.tenant_name}
                  </EntityLinkButton>
                )
              ) : (
                <span className="text-muted-foreground">—</span>
              )}
            </TableCell>
            <TableCell>
              {unit.lease_id ? (
                readOnly ? (
                  'מקושר'
                ) : (
                  <EntityLinkButton onClick={() => void openLeaseById(unit.lease_id!)}>
                    צפייה
                  </EntityLinkButton>
                )
              ) : (
                <span className="text-muted-foreground">—</span>
              )}
            </TableCell>
            {!readOnly ? (
              <TableCell onClick={(e) => e.stopPropagation()}>
                <UnitMarketingButton
                  property={{
                    ...propertySlice,
                    title: propertySlice.title || `נכס`,
                  }}
                  unit={unit}
                  showStatus
                />
              </TableCell>
            ) : null}
            {onEdit && !readOnly ? (
              <TableCell>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label="עריכת יחידה"
                  onClick={(e) => { e.stopPropagation(); onEdit(unit); }}
                >
                  <Pencil className="h-4 w-4" />
                </Button>
              </TableCell>
            ) : null}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
