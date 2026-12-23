import { Building2, Layers, Pencil, User } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { PropertyWithUnits } from '../../types/domain';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card, CardContent } from '../ui/Card';
import { unitShowsTenant } from '../../lib/unitOccupancy';
import type { PropertyUnit, UnitStatus } from '../../types/domain';
import { UNIT_STATUS_LABELS } from '../../types/domain';
import { UnitMarketingButton } from './UnitMarketingButton';

const STATUS_VARIANT: Record<string, 'success' | 'primary' | 'warning' | 'outline'> = {
  occupied: 'success',
  available: 'primary',
  maintenance: 'warning',
  reserved: 'outline',
};

type ManagedUnitCardProps = {
  unit: PropertyUnit & { propertyTitle: string };
  rentLabel: string;
  occupancyLabel?: string;
  onOpen: () => void;
  onEdit: () => void;
  propertyMeta?: Pick<PropertyWithUnits, 'id' | 'title' | 'city' | 'address'>;
};

export function ManagedUnitCard({ unit, rentLabel, occupancyLabel, onOpen, onEdit, propertyMeta }: ManagedUnitCardProps) {
  const status = unit.unit_status as UnitStatus;
  const property = propertyMeta ?? {
    id: unit.property_id,
    title: unit.propertyTitle,
    city: '',
    address: '',
  };

  return (
    <Card
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen();
        }
      }}
      className="h-full cursor-pointer transition-all hover:-translate-y-0.5 hover:border-primary/45 hover:shadow-lg hover:shadow-primary/10"
    >
      <CardContent className="space-y-3 p-5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-lg font-bold">
              <Layers className="h-4 w-4 shrink-0 text-primary" />
              יחידה {unit.unit_number}
            </p>
            {unit.unit_name ? <p className="text-meta truncate text-sm">{unit.unit_name}</p> : null}
          </div>
          <div className="flex flex-col items-end gap-1">
            <Badge variant={STATUS_VARIANT[status] ?? 'outline'}>{UNIT_STATUS_LABELS[status]}</Badge>
            {occupancyLabel ? <p className="text-meta text-xs">{occupancyLabel}</p> : null}
          </div>
        </div>

        <Link
          to={`/broker/properties/${unit.property_id}`}
          onClick={(e) => e.stopPropagation()}
          className="flex items-center gap-1.5 text-sm text-primary hover:underline"
        >
          <Building2 className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{unit.propertyTitle}</span>
        </Link>

        {unitShowsTenant(unit) && unit.tenant_name ? (
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <User className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{unit.tenant_name}</span>
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">אין שוכר משויך</p>
        )}

        <div className="flex items-end justify-between gap-2 border-t border-border/80 pt-3">
          <div>
            {unit.area_sqm ? (
              <p className="text-meta text-xs">{unit.area_sqm} מ&quot;ר</p>
            ) : null}
            {rentLabel !== '—' && rentLabel !== 'חסר' ? (
              <p className="text-lg font-bold text-primary">{rentLabel}</p>
            ) : (
              <p className="text-sm text-muted-foreground">{rentLabel === 'חסר' ? 'דמי שכירות חסרים' : 'ללא שכ"ד'}</p>
            )}
          </div>
          <div className="flex flex-col items-end gap-1.5">
            <UnitMarketingButton property={property} unit={unit} />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                onEdit();
              }}
            >
              <Pencil className="h-4 w-4" />
              עריכה
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}