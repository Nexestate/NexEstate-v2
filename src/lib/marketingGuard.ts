import type { PropertyStatus, PropertyVisibility } from '../types';
import type { PropertyWithUnits } from '../types/domain';
import { hasExplicitMarketingIntent, isMarketingListingStatus } from './marketingListings';

/** Strip marketing publish flags from managed-property edit saves — use PropertyMarketingCard only. */
export function sanitizeManagedPropertyUpdate(
  payload: Record<string, unknown>,
): Record<string, unknown> {
  const next = { ...payload };
  next.featured = false;
  if (typeof next.status === 'string' && isMarketingListingStatus(next.status)) {
    delete next.status;
  }
  if (next.visibility === 'public' || next.visibility === 'auction') {
    next.visibility = 'private' as PropertyVisibility;
  }
  return next;
}

export type PublishBuildingMarketingInput = {
  property: Pick<PropertyWithUnits, 'id' | 'title' | 'units'>;
  dealType: PropertyStatus;
  confirmWholeBuilding: boolean;
};

export function canPublishWholeBuildingAsListing(
  property: Pick<PropertyWithUnits, 'units'>,
): { ok: boolean; reason?: string } {
  const units = property.units ?? [];
  if (units.length === 0) {
    return { ok: true };
  }
  const occupied = units.filter((u) => u.unit_status === 'occupied').length;
  if (occupied > 0 && units.length > 1) {
    return {
      ok: false,
      reason:
        'בניין עם יחידות תפוסות — פרסמו יחידה פנויה בנפרד. פרסום הבניין כולו ייפתח רק באישור מפורש.',
    };
  }
  return { ok: true };
}

export function publicListingRequiresFeatured(): true {
  return true;
}

export function isPubliclySearchableListing(row: {
  featured?: boolean | null;
  visibility?: string | null;
  status?: string | null;
}): boolean {
  return (
    Boolean(row.featured) &&
    (row.visibility === 'public' || row.visibility === 'auction') &&
    isMarketingListingStatus(String(row.status ?? ''))
  );
}

export function clearMarketingListingFields(): {
  featured: boolean;
  visibility: PropertyVisibility;
} {
  return { featured: false, visibility: 'private' };
}

export function marketingListingSummary(property: Pick<PropertyWithUnits, 'status' | 'featured' | 'visibility'>): string {
  if (hasExplicitMarketingIntent(property)) {
    return 'מודעה פעילה ברשימת «נכסים לשיווק» (פנימי).';
  }
  if (isPubliclySearchableListing(property)) {
    return 'גלוי בחיפוש הציבורי — מומלץ להסיר אם לא מתוכנן.';
  }
  if (property.visibility === 'public') {
    return 'נראות ציבורית ללא מודעה מפורסמת — לא אמור להופיע בחיפוש לאחר התיקון.';
  }
  return 'נכס מנוהל פנימי — ללא מודעת שיווק.';
}