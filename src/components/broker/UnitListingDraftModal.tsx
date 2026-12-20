import { useEffect, useState } from 'react';
import { Modal } from '../ui/Modal';
import { FileInputButton } from '../ui/FileInputButton';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { MoneyInput } from '../ui/MoneyInput';
import { useToast } from '../../contexts/ToastContext';
import {
  buildInitialUnitListingDraft,
  draftKey,
  loadUnitListingDraft,
  removeUnitListingDraft,
  saveUnitListingDraft,
  type UnitListingDraft,
} from '../../lib/marketingListingDraft';
import {
  setMarketingListingLifecycle,
  upsertUnitMarketingListing,
  uploadMarketingListingImage,
} from '../../lib/services/marketingListingService';
import {
  deleteMarketingListingVideo,
  fetchMarketingListingVideos,
  patchMarketingListingVideo,
  reorderMarketingListingVideos,
  uploadMarketingListingVideo,
} from '../../lib/services/marketingListingVideoService';
import { resolveMarketingStorageUrl } from '../../lib/services/marketingMediaUrls';
import { MARKETING_VIDEO_BUCKET } from '../../lib/marketingVideoRules';
import type { LocalMarketingVideo } from '../property/PropertyVideoUploader';
import { isDemoMode } from '../../lib/services/serviceHelpers';
import { isMarketingVideoProductEnabled } from '../../lib/productCapabilities';
import {
  PropertyVideoUploader,
  type PropertyVideoUploaderValue,
} from '../property/PropertyVideoUploader';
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
  const [listingId, setListingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [publishConfirm, setPublishConfirm] = useState(false);
  const [galleryInput, setGalleryInput] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [videos, setVideos] = useState<PropertyVideoUploaderValue>({ items: [], primaryIndex: 0 });
  const [deletedRemoteVideoIds, setDeletedRemoteVideoIds] = useState<string[]>([]);
  const videoProductOn = isMarketingVideoProductEnabled();

  useEffect(() => {
    if (!open) return;
    const key = draftKey(property.id, unit.id, 'for_rent');
    const local = loadUnitListingDraft(key);
    const base = local ?? buildInitialUnitListingDraft(property, unit);
    setDraft(base);
    setGalleryInput((base.imageUrls ?? []).join('\n'));
    setPublishConfirm(false);
    setListingId(null);
    setVideos({ items: [], primaryIndex: 0 });
    setDeletedRemoteVideoIds([]);
    if (!isDemoMode()) {
      void (async () => {
        try {
          const { fetchUnitMarketingListing } = await import('../../lib/services/marketingListingService');
          const row = await fetchUnitMarketingListing(property.id, unit.id);
          if (!row) return;
          setListingId(row.id);
          if (videoProductOn) {
            const remoteVideos = await fetchMarketingListingVideos(row.id);
            const remoteItems: LocalMarketingVideo[] = [];
            let primaryIndex = 0;
            for (let i = 0; i < remoteVideos.length; i++) {
              const v = remoteVideos[i]!;
              if (v.video_role === 'primary') primaryIndex = i;
              const previewUrl = await resolveMarketingStorageUrl(v.storage_path, MARKETING_VIDEO_BUCKET);
              remoteItems.push({
                id: `remote-${v.id}`,
                remoteId: v.id,
                previewUrl,
                title: v.title ?? 'סרטון',
                description: v.description ?? '',
                videoRole: v.video_role,
                reelPrimary: v.reel_primary,
                status: v.status === 'ready' ? 'ready' : 'error',
                error: v.error_message ?? undefined,
              });
            }
            setVideos({ items: remoteItems, primaryIndex });
          }
          setDraft({
            ...base,
            title: row.title,
            description: row.description ?? '',
            city: row.marketing_city ?? base.city,
            address: row.marketing_address ?? base.address,
            areaSqm: row.marketing_area_sqm != null ? String(row.marketing_area_sqm) : base.areaSqm,
            floor: row.marketing_floor != null ? String(row.marketing_floor) : base.floor,
            askPrice: row.asking_price != null ? String(row.asking_price) : '',
            availableFrom: row.available_from ?? base.availableFrom,
            listingStatus:
              row.lifecycle_status === 'published'
                ? 'published'
                : row.lifecycle_status === 'paused'
                  ? 'paused'
                  : row.lifecycle_status === 'ready'
                    ? 'ready'
                    : 'draft',
          });
        } catch {
          /* local fallback only in demo / schema gap */
        }
      })();
    }
  }, [open, property, unit]);

  const askPriceNumber = (): number | null => {
    const n = Number(draft.askPrice.replace(/,/g, ''));
    return Number.isFinite(n) && n > 0 ? n : null;
  };

  const persistRemote = async (
    lifecycle: UnitListingDraft['listingStatus'],
    toastTitle: string,
  ): Promise<string | null> => {
    const row = await upsertUnitMarketingListing({
      property,
      unit,
      title: draft.title,
      description: draft.description,
      askPrice: askPriceNumber(),
      availableFrom: draft.availableFrom || null,
      lifecycleStatus:
        lifecycle === 'published'
          ? 'published'
          : lifecycle === 'paused'
            ? 'paused'
            : lifecycle === 'ready'
              ? 'ready'
              : 'draft',
    });
    if (imageFile) {
      await uploadMarketingListingImage(row.id, imageFile);
      setImageFile(null);
    }
    if (videoProductOn) {
      for (const id of deletedRemoteVideoIds) {
        await deleteMarketingListingVideo(id);
      }
      setDeletedRemoteVideoIds([]);

      let order = 0;
      const remoteOrderIds: string[] = [];
      for (const item of videos.items) {
        if (item.remoteId) {
          remoteOrderIds.push(item.remoteId);
          const isPrimary = order === videos.primaryIndex;
          await patchMarketingListingVideo(item.remoteId, {
            title: item.title,
            description: item.description,
            video_role: isPrimary ? 'primary' : item.videoRole,
            reel_primary: item.reelPrimary,
            sort_order: order,
          });
          order += 1;
          continue;
        }
        if (item.status !== 'pending' || !item.file) continue;
        await uploadMarketingListingVideo({
          listingId: row.id,
          file: item.file,
          posterFile: item.posterFile,
          title: item.title,
          description: item.description,
          videoRole:
            order === videos.primaryIndex ? 'primary' : item.videoRole,
          reelPrimary: item.reelPrimary,
          sortOrder: order,
        });
        order += 1;
      }
      if (remoteOrderIds.length) {
        await reorderMarketingListingVideos(row.id, remoteOrderIds);
      }
      if (videoProductOn && row.id) {
        const refreshed = await fetchMarketingListingVideos(row.id);
        let primaryIndex = 0;
        const remoteItems: LocalMarketingVideo[] = [];
        for (let i = 0; i < refreshed.length; i++) {
          const v = refreshed[i]!;
          if (v.video_role === 'primary') primaryIndex = i;
          const previewUrl = await resolveMarketingStorageUrl(v.storage_path, MARKETING_VIDEO_BUCKET);
          remoteItems.push({
            id: `remote-${v.id}`,
            remoteId: v.id,
            previewUrl,
            title: v.title ?? 'סרטון',
            description: v.description ?? '',
            videoRole: v.video_role,
            reelPrimary: v.reel_primary,
            status: 'ready',
          });
        }
        setVideos({ items: remoteItems, primaryIndex });
      }
    }
    setListingId(row.id);
    const next: UnitListingDraft = {
      ...draft,
      listingStatus: lifecycle,
      updatedAt: new Date().toISOString(),
    };
    setDraft(next);
    toast({
      title: toastTitle,
      description: 'המודעה נשמרה. דמי השכירות הניהוליים ופרטי הבניין לא השתנו.',
      variant: 'success',
    });
    return row.id;
  };

  const persist = async (next: UnitListingDraft, toastTitle: string) => {
    if (isDemoMode()) {
      saveUnitListingDraft(next);
      setDraft(next);
      toast({
        title: toastTitle,
        description: 'נשמר מקומית (דמו) — לא משנה דמי שכירות ניהוליים.',
        variant: 'success',
      });
      return;
    }
    setSaving(true);
    try {
      setDraft(next);
      await persistRemote(next.listingStatus, toastTitle);
    } catch (err) {
      toast({
        title: 'שמירה נכשלה',
        description: (err as Error).message,
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const syncGallery = (): string[] =>
    galleryInput
      .split(/\n/)
      .map((s) => s.trim())
      .filter(Boolean);

  const saveDraft = () => {
    void persist(
      { ...draft, imageUrls: syncGallery(), listingStatus: 'draft', updatedAt: new Date().toISOString() },
      'טיוטה נשמרה',
    );
  };

  const markReady = () => {
    void persist(
      { ...draft, imageUrls: syncGallery(), listingStatus: 'ready', updatedAt: new Date().toISOString() },
      'מודעה מוכנה — ממתינה לאישור פרסום מפורש',
    );
  };

  const pauseListing = async () => {
    if (isDemoMode()) {
      await persist(
        { ...draft, imageUrls: syncGallery(), listingStatus: 'paused', updatedAt: new Date().toISOString() },
        'הפרסום הושהה',
      );
      onClose();
      return;
    }
    setSaving(true);
    try {
      const id = listingId ?? (await persistRemote('paused', 'הפרסום הושהה'));
      if (id) await setMarketingListingLifecycle(id, 'paused');
      onClose();
    } catch (err) {
      toast({ title: 'השהיה נכשלה', description: (err as Error).message, variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const removeListing = async () => {
    if (isDemoMode()) {
      removeUnitListingDraft(property.id, unit.id);
      toast({ title: 'הוסרה מהשיווק', variant: 'success' });
      onClose();
      return;
    }
    setSaving(true);
    try {
      const id = listingId ?? (await persistRemote('draft', 'מעדכן…'));
      if (id) await setMarketingListingLifecycle(id, 'removed');
      removeUnitListingDraft(property.id, unit.id);
      toast({ title: 'הוסרה מהשיווק', variant: 'success' });
      onClose();
    } catch (err) {
      toast({ title: 'הסרה נכשלה', description: (err as Error).message, variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const confirmPublish = () => {
    void persist(
      {
        ...draft,
        imageUrls: syncGallery(),
        listingStatus: 'published',
        updatedAt: new Date().toISOString(),
      },
      'המודעה פורסמה (יחידה בלבד)',
    ).then(() => {
      setPublishConfirm(false);
      onClose();
    });
  };

  const rentHint =
    unit.monthly_rent != null
      ? `דמי שכירות ניהוליים: ${unit.monthly_rent.toLocaleString('he-IL')} ₪ — לא יעודכן מכאן`
      : 'אין דמי שכירות ניהוליים רשומים';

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
              <MoneyInput
                label=""
                placeholder={unit.monthly_rent != null ? String(unit.monthly_rent) : 'מחיר לפרסום'}
                value={draft.askPrice}
                onChange={(v) => setDraft((d) => ({ ...d, askPrice: v }))}
                className="space-y-0"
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
            <FileInputButton
              className="sm:col-span-2"
              label="העלאת תמונה לגלריה"
              accept="image/*"
              hint="התמונה תועלה בעת השמירה"
              mode="select"
              onSelect={(file) => setImageFile(file)}
            />
            {videoProductOn ? (
              <div className="sm:col-span-2">
                <PropertyVideoUploader
                  value={videos}
                  disabled={saving}
                  onChange={(next) => {
                    const removedRemote = videos.items.filter(
                      (i) => i.remoteId && !next.items.some((n) => n.id === i.id),
                    );
                    if (removedRemote.length) {
                      setDeletedRemoteVideoIds((prev) => [
                        ...prev,
                        ...removedRemote.map((r) => r.remoteId!),
                      ]);
                    }
                    setVideos(next);
                  }}
                />
              </div>
            ) : null}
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
              <Button type="button" variant="outline" onClick={() => void saveDraft()} disabled={saving}>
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