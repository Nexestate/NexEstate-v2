import { useEffect, useState } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { useToast } from '../../contexts/ToastContext';
import {
  buildInitialUnitListingDraft,
  canDraftUnitListing,
  draftKey,
  loadUnitListingDraft,
  saveUnitListingDraft,
  type UnitListingDraft,
} from '../../lib/marketingListingDraft';
import { isMarketingListingsDbEnabled } from '../../lib/marketingListingsSchema';
import {
  createMarketingListingDraft,
  updateMarketingListing,
  uploadMarketingListingCover,
} from '../../lib/services';
import { isDemoMode } from '../../lib/services/serviceHelpers';
import type { PropertyUnit, PropertyWithUnits } from '../../types/domain';

type Props = {
  open: boolean;
  onClose: () => void;
  property: Pick<PropertyWithUnits, 'id' | 'title' | 'city' | 'address'>;
  unit: PropertyUnit;
};

export function UnitListingDraftModal({ open, onClose, property, unit }: Props) {
  const { toast } = useToast();
  const [draft, setDraft] = useState<UnitListingDraft>(() =>
    buildInitialUnitListingDraft(property, unit),
  );
  const [coverFile, setCoverFile] = useState<File | null>(null);

  useEffect(() => {
    if (!open) return;
    const key = draftKey(property.id, unit.id, 'for_rent');
    const existing = loadUnitListingDraft(key);
    setDraft(existing ?? buildInitialUnitListingDraft(property, unit));
  }, [open, property, unit]);

  const useListingService = isDemoMode() || isMarketingListingsDbEnabled();

  const save = async (listingStatus: UnitListingDraft['listingStatus']) => {
    if (!canDraftUnitListing()) {
      toast({ title: 'לא זמין', description: 'טיוטת פרסום אינה מופעלת בסביבה זו.', variant: 'warning' });
      return;
    }
    try {
      if (useListingService) {
        const row = await createMarketingListingDraft({
          propertyId: draft.propertyId,
          unitId: draft.unitId,
          listingType: 'rent',
          title: draft.title,
          description: draft.description,
          marketingCity: draft.city,
          marketingAddress: draft.address,
          marketingAreaSqm: draft.areaSqm ? Number(draft.areaSqm) : undefined,
          marketingFloor: draft.floor ? Number(draft.floor) : undefined,
          askingPrice: draft.askPrice ? Number(draft.askPrice) : undefined,
          availableFrom: draft.availableFrom || undefined,
        });
        if (coverFile && isMarketingListingsDbEnabled()) {
          await uploadMarketingListingCover(row.id, draft.propertyId, coverFile);
        }
        if (listingStatus === 'ready') {
          await updateMarketingListing(row.id, { lifecycleStatus: 'ready' });
        }
      } else {
        const next: UnitListingDraft = {
          ...draft,
          listingStatus,
          updatedAt: new Date().toISOString(),
        };
        saveUnitListingDraft(next);
        setDraft(next);
      }
      toast({
        title: listingStatus === 'ready' ? 'טיוטה מוכנה' : 'טיוטה נשמרה',
        description: useListingService
          ? 'נשמר במנגנון מודעות (בדיקה) — לא משנה שכ״ד חוזי.'
          : 'נשמר מקומית ל-QA — לא פורסם באתר.',
        variant: 'success',
      });
      onClose();
    } catch {
      toast({ title: 'שגיאה', description: 'לא ניתן לשמור את המודעה.', variant: 'error' });
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="פרסום להשכרה (טיוטה)" size="lg">
      <p className="text-meta mb-4 text-sm">
        מודעת שיווק נפרדת מנתוני הניהול. שינוי מחיר מבקש כאן אינו משנה שכ״ד חוזי או יחידה. כשהסכימה המקומית
        פעילה (`VITE_MARKETING_LISTINGS_DB`), הטיוטה נשמרת ב-`marketing_listings` — לא ב-localStorage.
      </p>
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="נכס מקור" value={draft.propertyTitle} readOnly />
          <Field label="יחידה" value={`יח׳ ${draft.unitNumber}`} readOnly />
          <label className="space-y-1 text-sm sm:col-span-2">
            <span className="text-muted-foreground">כותרת מודעה</span>
            <Input
              value={draft.title}
              onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
            />
          </label>
          <label className="space-y-1 text-sm sm:col-span-2">
            <span className="text-muted-foreground">תיאור</span>
            <textarea
              className="min-h-[88px] w-full rounded-xl border border-border bg-muted/40 px-3 py-2 text-sm"
              value={draft.description}
              onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))}
            />
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground">עיר</span>
            <Input value={draft.city} onChange={(e) => setDraft((d) => ({ ...d, city: e.target.value }))} />
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground">כתובת</span>
            <Input
              value={draft.address}
              onChange={(e) => setDraft((d) => ({ ...d, address: e.target.value }))}
            />
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground">שטח (מ״ר)</span>
            <Input
              value={draft.areaSqm}
              onChange={(e) => setDraft((d) => ({ ...d, areaSqm: e.target.value }))}
            />
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground">קומה</span>
            <Input
              value={draft.floor}
              onChange={(e) => setDraft((d) => ({ ...d, floor: e.target.value }))}
            />
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground">מחיר מבקש (שיווקי)</span>
            <Input
              inputMode="decimal"
              value={draft.askPrice}
              onChange={(e) => setDraft((d) => ({ ...d, askPrice: e.target.value }))}
            />
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground">זמינות מ-</span>
            <Input
              type="date"
              value={draft.availableFrom}
              onChange={(e) => setDraft((d) => ({ ...d, availableFrom: e.target.value }))}
            />
          </label>
          {isMarketingListingsDbEnabled() && !isDemoMode() ? (
            <label className="space-y-1 text-sm sm:col-span-2">
              <span className="text-muted-foreground">תמונת שער (Storage)</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="block w-full text-sm"
                onChange={(e) => setCoverFile(e.target.files?.[0] ?? null)}
              />
            </label>
          ) : null}
        </div>
        <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
          <Button type="button" variant="outline" onClick={onClose}>
            ביטול
          </Button>
          <Button type="button" variant="outline" onClick={() => save('draft')}>
            שמור טיוטה
          </Button>
          <Button type="button" onClick={() => save('ready')}>
            סמן מוכן לפרסום (QA)
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function Field({
  label,
  value,
  readOnly,
}: {
  label: string;
  value: string;
  readOnly?: boolean;
}) {
  return (
    <label className="space-y-1 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <Input value={value} readOnly={readOnly} />
    </label>
  );
}
