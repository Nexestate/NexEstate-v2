import { useEffect, useState } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { useToast } from '../../contexts/ToastContext';
import {
  buildInitialUnitListingDraft,
  draftKey,
  loadUnitListingDraft,
  removeUnitListingDraft,
  saveUnitListingDraft,
  type UnitListingDraft,
} from '../../lib/marketingListingDraft';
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
  const [publishConfirm, setPublishConfirm] = useState(false);
  const [galleryInput, setGalleryInput] = useState('');

  useEffect(() => {
    if (!open) return;
    const key = draftKey(property.id, unit.id, 'for_rent');
    const existing = loadUnitListingDraft(key);
    const base = existing ?? buildInitialUnitListingDraft(property, unit);
    setDraft(base);
    setGalleryInput((base.imageUrls ?? []).join('\n'));
    setPublishConfirm(false);
  }, [open, property, unit]);

  const persist = (next: UnitListingDraft, toastTitle: string) => {
    saveUnitListingDraft(next);
    setDraft(next);
    toast({
      title: toastTitle,
      description: 'נשמר מקומית — לא משנה שכ״ד ניהולי ולא מפרסם את הבניין כולו.',
      variant: 'success',
    });
  };

  const syncGallery = (): string[] =>
    galleryInput
      .split(/\n/)
      .map((s) => s.trim())
      .filter(Boolean);

  const saveDraft = () => {
    persist(
      { ...draft, imageUrls: syncGallery(), listingStatus: 'draft', updatedAt: new Date().toISOString() },
      'טיוטה נשמרה',
    );
  };

  const markReady = () => {
    persist(
      { ...draft, imageUrls: syncGallery(), listingStatus: 'ready', updatedAt: new Date().toISOString() },
      'מודעה מוכנה — ממתינה לאישור פרסום מפורש',
    );
  };

  const pauseListing = () => {
    persist(
      { ...draft, imageUrls: syncGallery(), listingStatus: 'paused', updatedAt: new Date().toISOString() },
      'הפרסום הושהה',
    );
    onClose();
  };

  const removeListing = () => {
    removeUnitListingDraft(property.id, unit.id);
    toast({ title: 'הוסרה מהשיווק', variant: 'success' });
    onClose();
  };

  const confirmPublish = () => {
    persist(
      {
        ...draft,
        imageUrls: syncGallery(),
        listingStatus: 'published',
        updatedAt: new Date().toISOString(),
      },
      'פרסום אושר (שמירה מקומית ל-QA)',
    );
    setPublishConfirm(false);
    onClose();
  };

  const rentHint =
    unit.monthly_rent != null
      ? `שכ״ד ניהולי: ${unit.monthly_rent.toLocaleString('he-IL')} ₪ — לא יעודכן מכאן`
      : 'אין שכ״ד ניהולי רשום';

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title="שיווק היחידה"
        size="lg"
      >
        <p className="text-meta mb-4 text-sm">
          מודעה ליחידה {unit.unit_number} בנכס «{property.title}» בלבד — לא לפרסם את הבניין כולו. {rentHint}.
        </p>
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="נכס" value={draft.propertyTitle} readOnly />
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
              <Input value={draft.floor} onChange={(e) => setDraft((d) => ({ ...d, floor: e.target.value }))} />
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-muted-foreground">מחיר שיווקי מבוקש</span>
              <Input
                inputMode="decimal"
                placeholder={unit.monthly_rent != null ? `לדוגמה ${unit.monthly_rent}` : 'מחיר לפרסום'}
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
            <label className="space-y-1 text-sm sm:col-span-2">
              <span className="text-muted-foreground">גלריה (קישורי תמונה, שורה לכל תמונה)</span>
              <textarea
                className="min-h-[64px] w-full rounded-xl border border-border bg-muted/40 px-3 py-2 text-sm"
                value={galleryInput}
                onChange={(e) => setGalleryInput(e.target.value)}
                placeholder="https://..."
              />
            </label>
          </div>
          <div className="flex flex-wrap justify-between gap-2 border-t border-border pt-4">
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" onClick={pauseListing}>
                השהיית פרסום
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={removeListing}>
                הסרה מהשיווק
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" onClick={onClose}>
                ביטול
              </Button>
              <Button type="button" variant="outline" onClick={saveDraft}>
                שמור טיוטה
              </Button>
              <Button type="button" variant="outline" onClick={markReady}>
                סמן מוכן לפרסום
              </Button>
              <Button type="button" onClick={() => setPublishConfirm(true)}>
                אישור פרסום מפורש…
              </Button>
            </div>
          </div>
        </div>
      </Modal>

      <Modal open={publishConfirm} onClose={() => setPublishConfirm(false)} title="אישור פרסום מודעת יחידה">
        <p className="text-sm text-muted-foreground">
          לפרסם את יחידה {unit.unit_number} בלבד? לא יתבצע פרסום אוטומטי לציבור לפני אישור זה. הבניין כולו לא
          יפורסם.
        </p>
        <ModalFooter>
          <Button type="button" variant="outline" onClick={() => setPublishConfirm(false)}>
            ביטול
          </Button>
          <Button type="button" onClick={confirmPublish}>
            מאשר פרסום
          </Button>
        </ModalFooter>
      </Modal>
    </>
  );
}

function ModalFooter({ children }: { children: React.ReactNode }) {
  return <div className="mt-6 flex flex-wrap justify-end gap-2">{children}</div>;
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