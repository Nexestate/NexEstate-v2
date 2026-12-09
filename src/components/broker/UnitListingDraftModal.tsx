import { useEffect, useState } from 'react';
import { Modal } from '../ui/Modal';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { MarketingListingGallery } from './MarketingListingGallery';
import { useToast } from '../../contexts/ToastContext';
import { buildInitialUnitListingDraft, type UnitListingDraft } from '../../lib/marketingListingDraft';
import { MARKETING_LISTING_LIFECYCLE_LABELS } from '../../lib/marketingListingLabels';
import { isMarketingListingsDbEnabled, type MarketingListingRow } from '../../lib/marketingListingsSchema';
import {
  createMarketingListingDraft,
  fetchMarketingListingsForProperty,
  findOpenListingForUnit,
  publishMarketingListing,
  PUBLISH_BLOCK_MESSAGES,
  setMarketingListingLifecycle,
  updateMarketingListing,
} from '../../lib/services';
import { isDemoMode, ServiceError } from '../../lib/services/serviceHelpers';
import type { PropertyUnit, PropertyWithUnits } from '../../types/domain';

type Props = {
  open: boolean;
  onClose: () => void;
  property: Pick<PropertyWithUnits, 'id' | 'title' | 'city' | 'address'>;
  unit: PropertyUnit;
  onChanged?: () => void;
};

function draftFromListing(base: UnitListingDraft, row: MarketingListingRow): UnitListingDraft {
  return {
    ...base,
    title: row.title,
    description: row.description ?? '',
    city: row.marketing_city ?? '',
    address: row.marketing_address ?? '',
    areaSqm: row.marketing_area_sqm != null ? String(row.marketing_area_sqm) : '',
    floor: row.marketing_floor != null ? String(row.marketing_floor) : '',
    askPrice: row.asking_price != null ? String(row.asking_price) : '',
    availableFrom: row.available_from ?? '',
  };
}

function toNumber(value: string): number | undefined {
  if (!value.trim()) return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

/** Unit-scoped marketing ad editor. Never writes to properties / property_units / leases. */
export function UnitListingDraftModal({ open, onClose, property, unit, onChanged }: Props) {
  const { toast } = useToast();
  const [draft, setDraft] = useState<UnitListingDraft>(() => buildInitialUnitListingDraft(property, unit));
  const [listing, setListing] = useState<MarketingListingRow | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmPublish, setConfirmPublish] = useState(false);
  const galleryEnabled = isMarketingListingsDbEnabled() && !isDemoMode();

  useEffect(() => {
    if (!open) return;
    const base = buildInitialUnitListingDraft(property, unit);
    setLoading(true);
    setConfirmPublish(false);
    findOpenListingForUnit(property.id, unit.id)
      .then((row) => {
        setListing(row);
        setDraft(row ? draftFromListing(base, row) : base);
      })
      .catch(() => {
        setListing(null);
        setDraft(base);
      })
      .finally(() => setLoading(false));
  }, [open, property, unit]);

  const fail = (err: unknown, fallback: string) =>
    toast({
      title: 'שגיאה',
      description: err instanceof ServiceError ? err.message : fallback,
      variant: 'error',
    });

  const persist = async (): Promise<MarketingListingRow> => {
    const fields = {
      title: draft.title.trim(),
      description: draft.description,
      marketingCity: draft.city,
      marketingAddress: draft.address,
      marketingAreaSqm: toNumber(draft.areaSqm),
      marketingFloor: toNumber(draft.floor),
      askingPrice: toNumber(draft.askPrice),
      availableFrom: draft.availableFrom || undefined,
    };
    const row = listing
      ? await updateMarketingListing(listing.id, fields)
      : await createMarketingListingDraft({
          propertyId: property.id,
          unitId: unit.id,
          listingType: 'rent',
          ...fields,
        });
    setListing(row);
    return row;
  };

  const saveDraft = async () => {
    setSaving(true);
    try {
      await persist();
      toast({ title: 'הטיוטה נשמרה', description: 'המודעה לא פורסמה. נתוני הניהול לא השתנו.', variant: 'success' });
      onChanged?.();
    } catch (err) {
      fail(err, 'לא ניתן לשמור את המודעה.');
    } finally {
      setSaving(false);
    }
  };

  const publish = async () => {
    setSaving(true);
    try {
      const row = await persist();
      const scoped = await fetchMarketingListingsForProperty(property.id);
      const result = await publishMarketingListing(row.id, unit, scoped);
      if ('blocked' in result) {
        toast({ title: 'לא פורסם', description: PUBLISH_BLOCK_MESSAGES[result.blocked], variant: 'warning' });
        return;
      }
      setListing(result.row);
      setConfirmPublish(false);
      toast({ title: 'המודעה פורסמה', description: `יחידה ${unit.unit_number} בלבד — הנכס המנוהל לא שונה.`, variant: 'success' });
      onChanged?.();
    } catch (err) {
      fail(err, 'הפרסום נכשל.');
    } finally {
      setSaving(false);
    }
  };

  const setLifecycle = async (lifecycle: 'paused' | 'removed') => {
    if (!listing) return;
    setSaving(true);
    try {
      const row = await setMarketingListingLifecycle(listing.id, lifecycle);
      setListing(lifecycle === 'removed' ? null : row);
      toast({
        title: lifecycle === 'paused' ? 'המודעה הושהתה' : 'המודעה הוסרה',
        description: 'המודעה אינה מוצגת באתר הציבורי.',
        variant: 'success',
      });
      onChanged?.();
      if (lifecycle === 'removed') onClose();
    } catch (err) {
      fail(err, 'הפעולה נכשלה.');
    } finally {
      setSaving(false);
    }
  };

  const status = listing?.lifecycle_status;
  const unitAvailable = unit.unit_status === 'available';

  return (
    <Modal open={open} onClose={onClose} title={`מודעת השכרה · יח׳ ${unit.unit_number}`} size="lg">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Badge variant={status === 'published' ? 'success' : 'outline'} data-testid="listing-status">
          {status ? MARKETING_LISTING_LIFECYCLE_LABELS[status] : 'מודעה חדשה'}
        </Badge>
        {!unitAvailable ? <Badge variant="warning">היחידה אינה פנויה</Badge> : null}
      </div>
      <p className="text-meta mb-4 text-sm">
        מודעת שיווק ליחידה זו בלבד. מחיר מבקש, תיאור ותמונות נשמרים במודעה ואינם משנים את שכ״ד החוזי, את
        היחידה או את נראות הנכס המנוהל.
      </p>
      {loading ? (
        <p className="py-8 text-center text-sm text-muted-foreground">טוען מודעה...</p>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="נכס מקור" value={draft.propertyTitle} readOnly />
            <Field label="יחידה" value={`יח׳ ${draft.unitNumber}`} readOnly />
            <TextField
              className="sm:col-span-2"
              label="כותרת מודעה"
              name="listing-title"
              value={draft.title}
              onChange={(v) => setDraft((d) => ({ ...d, title: v }))}
            />
            <label className="space-y-1 text-sm sm:col-span-2">
              <span className="text-muted-foreground">תיאור</span>
              <textarea
                name="listing-description"
                className="min-h-[88px] w-full rounded-xl border border-border bg-muted/40 px-3 py-2 text-sm"
                value={draft.description}
                onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))}
              />
            </label>
            <TextField label="עיר" name="listing-city" value={draft.city} onChange={(v) => setDraft((d) => ({ ...d, city: v }))} />
            <TextField
              label="כתובת להצגה"
              name="listing-address"
              value={draft.address}
              onChange={(v) => setDraft((d) => ({ ...d, address: v }))}
            />
            <TextField
              label="שטח (מ״ר)"
              name="listing-area"
              inputMode="decimal"
              value={draft.areaSqm}
              onChange={(v) => setDraft((d) => ({ ...d, areaSqm: v }))}
            />
            <TextField label="קומה" name="listing-floor" inputMode="numeric" value={draft.floor} onChange={(v) => setDraft((d) => ({ ...d, floor: v }))} />
            <TextField
              label="מחיר מבקש לחודש (שיווקי)"
              name="listing-price"
              inputMode="decimal"
              value={draft.askPrice}
              onChange={(v) => setDraft((d) => ({ ...d, askPrice: v }))}
            />
            <TextField
              label="זמינות מ-"
              name="listing-available"
              type="date"
              value={draft.availableFrom}
              onChange={(v) => setDraft((d) => ({ ...d, availableFrom: v }))}
            />
          </div>

          {galleryEnabled && listing ? (
            <MarketingListingGallery
              listingId={listing.id}
              coverPath={listing.cover_image_path}
              onCoverChange={(path) => setListing((l) => (l ? { ...l, cover_image_path: path } : l))}
            />
          ) : galleryEnabled ? (
            <p className="text-xs text-muted-foreground">שמרו טיוטה כדי להוסיף תמונות.</p>
          ) : null}

          {confirmPublish ? (
            <div className="rounded-xl border border-warning/50 bg-warning/10 p-3 text-sm" role="alert">
              <p className="font-medium">לפרסם את יחידה {unit.unit_number} באתר הציבורי?</p>
              <p className="text-muted-foreground">
                רק המודעה תוצג. פרטי הנכס המנוהל, שוכרים, חוזים ותשלומים אינם נחשפים ואינם משתנים.
              </p>
              <div className="mt-2 flex justify-end gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setConfirmPublish(false)}>
                  ביטול
                </Button>
                <Button type="button" size="sm" disabled={saving} onClick={publish}>
                  אישור פרסום
                </Button>
              </div>
            </div>
          ) : null}

          <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="outline" onClick={onClose}>
              סגירה
            </Button>
            {status === 'published' ? (
              <Button type="button" variant="outline" disabled={saving} onClick={() => setLifecycle('paused')}>
                השהיית מודעה
              </Button>
            ) : null}
            {listing ? (
              <Button type="button" variant="ghost" disabled={saving} onClick={() => setLifecycle('removed')}>
                הסרת מודעה
              </Button>
            ) : null}
            <Button type="button" variant="outline" disabled={saving} onClick={saveDraft}>
              {status === 'published' ? 'שמירת שינויים' : 'שמירת טיוטה'}
            </Button>
            {status !== 'published' ? (
              <Button
                type="button"
                disabled={saving || !unitAvailable}
                onClick={() => setConfirmPublish(true)}
              >
                {status === 'paused' ? 'פרסום מחדש' : 'פרסום'}
              </Button>
            ) : null}
          </div>
        </div>
      )}
    </Modal>
  );
}

function Field({ label, value, readOnly }: { label: string; value: string; readOnly?: boolean }) {
  return (
    <label className="space-y-1 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <Input value={value} readOnly={readOnly} />
    </label>
  );
}

function TextField({
  label,
  name,
  value,
  onChange,
  type,
  inputMode,
  className,
}: {
  label: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  inputMode?: 'decimal' | 'numeric';
  className?: string;
}) {
  return (
    <label className={`space-y-1 text-sm ${className ?? ''}`}>
      <span className="text-muted-foreground">{label}</span>
      <Input name={name} type={type} inputMode={inputMode} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}
