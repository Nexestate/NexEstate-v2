import { Building2, ChevronLeft, Layers, MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '../ui/Badge';
import { Card, CardContent } from '../ui/Card';
import {
  propertyIncomeModeLabel,
  propertyIncomeSubtitle,
} from '../../lib/rentDisplayAggregates';
import { getOccupancyPercent } from '../../lib/utils';
import type { Lease, PropertyWithUnits } from '../../types/domain';
import { PropertyCoverImage } from '../property/PropertyCoverImage';

type ManagedPropertyCardProps = {
  property: PropertyWithUnits;
  leases: Lease[];
  showIncludingVat: boolean;
  modeLabel: string;
  formatPropertyIncome: (
    leases: Lease[],
    propertyId: string,
    unitRentFallback?: number,
    propertyUnits?: PropertyWithUnits['units'],
  ) => string;
};

export function ManagedPropertyCard({
  property,
  leases,
  showIncludingVat,
  modeLabel,
  formatPropertyIncome,
}: ManagedPropertyCardProps) {
  const occupancy = getOccupancyPercent(property.occupiedUnits, property.totalUnits);
  const cover = property.images?.[0];
  const vacant = Math.max(0, property.totalUnits - property.occupiedUnits);
  const incomeSubtitle = propertyIncomeSubtitle(
    showIncludingVat,
    leases,
    property.id,
    property.monthlyIncome,
  );

  return (
    <Link to={`/broker/properties/${property.id}`} className="group block">
      <Card className="h-full overflow-hidden transition-all hover:-translate-y-0.5 hover:border-primary/45 hover:shadow-lg hover:shadow-primary/10">
        {cover ? (
          <div className="relative h-36 overflow-hidden border-b border-border/80">
            <PropertyCoverImage
              imageRef={cover}
              className="h-full"
              imgClassName="h-full w-full transition-transform duration-300 group-hover:scale-105"
            />
            <Badge variant="success" className="absolute start-3 top-3 shadow-sm">
              תפוסה {occupancy}%
            </Badge>
          </div>
        ) : (
          <div className="flex h-28 items-center justify-center border-b border-border/80 bg-gradient-to-br from-primary/15 to-muted/30">
            <Building2 className="h-10 w-10 text-primary/70" />
          </div>
        )}
        <CardContent className="p-5">
          <div className="mb-3 flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="font-semibold group-hover:text-primary">{property.title}</h3>
              <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
                <MapPin className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {property.address}, {property.city}
                </span>
              </p>
            </div>
            <ChevronLeft className="h-5 w-5 shrink-0 text-muted-foreground group-hover:text-primary" />
          </div>

          <div className="grid grid-cols-3 gap-2 text-center text-sm">
            <div className="rounded-xl bg-muted/40 px-2 py-2.5">
              <p className="text-xs text-muted-foreground">יחידות</p>
              <p className="flex items-center justify-center gap-1 font-bold">
                <Layers className="h-3.5 w-3.5" />
                {property.occupiedUnits}/{property.totalUnits}
              </p>
              {vacant > 0 && <p className="text-[10px] text-warning">{vacant} פנויות</p>}
            </div>
            <div className="rounded-xl bg-muted/40 px-2 py-2.5">
              <p className="text-xs text-muted-foreground">
                הכנסה (
                {propertyIncomeModeLabel(
                  showIncludingVat,
                  modeLabel,
                  leases,
                  property.id,
                  property.monthlyIncome,
                )}
                )
              </p>
              <p className="font-bold text-primary">
                {formatPropertyIncome(
                  leases,
                  property.id,
                  property.monthlyIncome,
                  property.units,
                )}
              </p>
            </div>
            <div className="rounded-xl bg-muted/40 px-2 py-2.5">
              <p className="text-xs text-muted-foreground">סוג</p>
              <p className="truncate text-xs font-semibold">{property.kind ?? 'נכס'}</p>
            </div>
          </div>
          {incomeSubtitle ? (
            <p className="mt-2 text-center text-[10px] leading-tight text-warning">{incomeSubtitle}</p>
          ) : null}
        </CardContent>
      </Card>
    </Link>
  );
}