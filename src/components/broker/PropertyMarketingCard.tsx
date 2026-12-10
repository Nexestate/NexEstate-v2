import { AlertTriangle, Megaphone } from 'lucide-react';
import { canDraftUnitListing } from '../../lib/marketingListingDraft';
import { UnitMarketingButton } from './UnitMarketingButton';
import { Link } from 'react-router-dom';
import { useState } from 'react';
import { hasExplicitMarketingIntent } from '../../lib/marketingListings';
import {
  canPublishWholeBuildingAsListing,
  clearMarketingListingFields,
  marketingListingSummary,
} from '../../lib/marketingGuard';
import { revokePublishedListingMedia, updateProperty } from '../../lib/services';
import type { PropertyStatus } from '../../types';
import type { PropertyWithUnits } from '../../types/domain';
import { Button } from '../ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/Card';
import { Modal } from '../ui/Modal';
import { useToast } from '../../contexts/ToastContext';

type PropertyMarketingCardProps = {
  property: PropertyWithUnits;
  onUpdated: () => void;
};

export function PropertyMarketingCard({ property, onUpdated }: PropertyMarketingCardProps) {
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [wholeBuildingAck, setWholeBuildingAck] = useState(false);
  const listed = hasExplicitMarketingIntent(property);
  const marketingStatus: PropertyStatus =
    property.status === 'for_sale' || property.status === 'for_rent'
      ? (property.status as PropertyStatus)
      : 'for_rent';

  const unitCount = property.units?.length ?? 0;
  const vacantUnits = (property.units ?? []).filter((u) => u.unit_status !== 'occupied').length;
  const marketableUnits = (property.units ?? []).filter((u) => u.unit_status === 'available');
  const unitDraftEnabled = canDraftUnitListing();
  const buildingGuard = canPublishWholeBuildingAsListing(property);
  const needsWholeBuildingAck = unitCount > 1;
  const occupiedWarning = !buildingGuard.ok ? buildingGuard.reason : undefined;

  const runPublish = async () => {
    if (needsWholeBuildingAck && !wholeBuildingAck) return;
    setSaving(true);
    try {
      await updateProperty(property.id, {
        featured: true,
        status: marketingStatus,
        visibility: 'public',
      });
      toast({ variant: 'success', title: 'המודעה פורסמה לרשימת השיווק' });
      setConfirmOpen(false);
      onUpdated();
    } catch {
      toast({ variant: 'error', title: 'לא הצלחנו לפרסם את המודעה' });
    } finally {
      setSaving(false);
    }
  };

  const unpublish = async () => {
    setSaving(true);
    try {
      await updateProperty(property.id, clearMarketingListingFields());
      await revokePublishedListingMedia(property.id);
      toast({
        variant: 'success',
        title: 'המודעה הוסרה מהשיווק',
        description: 'תמונות שפורסמו ציבורית הוסרו ממכסה המודעה.',
      });
      onUpdated();
    } catch {
      toast({ variant: 'error', title: 'לא הצלחנו להסיר את המודעה' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Card className="dashboard-section border-border/80 elevation-card">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Megaphone className="h-4 w-4 text-primary" aria-hidden />
            שיווק ופרסום
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-muted-foreground">
          <p className="text-foreground/90">{marketingListingSummary(property)}</p>
          {listed ? (
            <>
              <p>
                הנכס מופיע ב<strong className="text-foreground">נכסים לשיווק</strong> (פנימי). זה לא מחליף מודעת
                יחידה נפרדת ב-PR #28.
              </p>
              <p className="text-xs text-muted-foreground">
                להסרה: לחצו «הסרה מהשיווק» כאן (בכרטיס «שיווק ופרסום» בסקירת הנכס). הפעולה מסירה חשיפה שיווקית בלבד — לא
                מוחקת נכס, יחידות, שוכרים, חוזים או תשלומים.
              </p>
              <div className="flex flex-wrap gap-2">
                <Link to="/broker/marketing-listings" className="text-primary hover:underline">
                  צפייה במודעות
                </Link>
                <Button type="button" size="sm" variant="outline" onClick={() => void unpublish()} disabled={saving}>
                  הסרה מהשיווק
                </Button>
              </div>
            </>
          ) : (
            <>
              <p>
                נכס מנוהל נשאר פנימי. פרסום בניין כולו יופיע כאן בלבד — לא דרך עריכת הנכס.
                {unitCount > 0 ? (
                  <>
                    {' '}
                    ({vacantUnits} יחידות פנויות מתוך {unitCount})
                  </>
                ) : null}
              </p>
              <Button type="button" size="sm" onClick={() => setConfirmOpen(true)} disabled={saving}>
                פרסום לשיווק…
              </Button>
            </>
          )}
          {unitDraftEnabled && marketableUnits.length > 0 ? (
            <div className="space-y-2 border-t border-border/80 pt-3">
              <p className="text-sm font-medium text-foreground">שיווק יחידות פנויות</p>
              <ul className="space-y-2">
                {marketableUnits.map((unit) => (
                  <li
                    key={unit.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/60 bg-muted/20 px-3 py-2"
                  >
                    <span>
                      יחידה {unit.unit_number}
                      {unit.unit_name ? ` · ${unit.unit_name}` : ''}
                    </span>
                    <UnitMarketingButton
                      property={{
                        id: property.id,
                        title: property.title,
                        city: property.city,
                        address: property.address,
                      }}
                      unit={unit}
                      showStatus
                    />
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Modal
        open={confirmOpen}
        onClose={() => {
          setConfirmOpen(false);
          setWholeBuildingAck(false);
        }}
        title="אישור פרסום מודעה"
      >
        <div className="space-y-4 text-sm">
          <p>האם לפרסם את הנכס הבא לרשימת «נכסים לשיווק»?</p>
          <ul className="list-inside list-disc space-y-1 text-muted-foreground">
            <li>
              <span className="text-foreground">{property.title}</span>
            </li>
            <li>
              סוג עסקה: {marketingStatus === 'for_sale' ? 'מכירה' : 'השכרה'}
            </li>
            <li>הנכס יסומן כמודעה פעילה — לא רק סטטוס פנימי בניהול</li>
          </ul>
          {needsWholeBuildingAck && (
            <div className="rounded-xl border border-warning/40 bg-warning/10 p-3">
              {occupiedWarning ? (
                <p className="flex items-start gap-2 text-warning">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                  <span>{occupiedWarning}</span>
                </p>
              ) : (
                <p className="text-muted-foreground">
                  לבניין יש {unitCount} יחידות — פרסום יחידה בודדת יתווסף במודול השיווק המלא.
                </p>
              )}
              <label className="mt-3 flex items-start gap-2">
                <input
                  type="checkbox"
                  className="mt-1 rounded border-border"
                  checked={wholeBuildingAck}
                  onChange={(e) => setWholeBuildingAck(e.target.checked)}
                />
                <span>אני מאשר פרסום הבניין כולו כמודעה (לא רק יחידה פנויה)</span>
              </label>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              onClick={() => void runPublish()}
              disabled={saving || (needsWholeBuildingAck && !wholeBuildingAck)}
            >
              {saving ? 'מפרסם…' : 'פרסם מודעה'}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setConfirmOpen(false);
                setWholeBuildingAck(false);
              }}
            >
              ביטול
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}