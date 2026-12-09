import { Megaphone } from 'lucide-react';
import {
  canDraftUnitListing,
  isUnitAvailableForMarketing,
  loadUnitListingDraftForUnit,
  unitListingMarketingUi,
} from '../../lib/marketingListingDraft';
import { useUnitListingDraft } from '../../contexts/UnitListingDraftContext';
import type { PropertyUnit, PropertyWithUnits } from '../../types/domain';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';

type Props = {
  property: Pick<PropertyWithUnits, 'id' | 'title' | 'city' | 'address'>;
  unit: PropertyUnit;
  size?: 'sm' | 'default';
  variant?: 'secondary' | 'outline' | 'default';
  showStatus?: boolean;
  className?: string;
  stopPropagation?: boolean;
};

export function UnitMarketingButton({
  property,
  unit,
  size = 'sm',
  variant = 'secondary',
  showStatus = false,
  className,
  stopPropagation = true,
}: Props) {
  const { openUnitListingDraft } = useUnitListingDraft();

  if (!canDraftUnitListing() || !isUnitAvailableForMarketing(unit)) {
    return null;
  }

  const ui = unitListingMarketingUi(property.id, unit.id);
  const draft = loadUnitListingDraftForUnit(property.id, unit.id);

  return (
    <span className={`inline-flex flex-wrap items-center gap-1.5 ${className ?? ''}`}>
      {showStatus && ui.statusLabel ? (
        <Badge variant="outline" className="text-xs">
          {ui.statusLabel}
        </Badge>
      ) : null}
      <Button
        type="button"
        size={size}
        variant={variant}
        data-testid={`unit-marketing-btn-${unit.id}`}
        aria-label={ui.buttonLabel}
        onClick={(e) => {
          if (stopPropagation) e.stopPropagation();
          openUnitListingDraft({ property, unit });
        }}
      >
        <Megaphone className="h-4 w-4" />
        {ui.buttonLabel}
      </Button>
      {showStatus && draft?.listingStatus === 'ready' ? (
        <span className="text-meta text-xs">ממתין לאישור פרסום</span>
      ) : null}
    </span>
  );
}