import { ImagePlus, Star, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Button } from '../ui/Button';
import { useToast } from '../../contexts/ToastContext';
import {
  deleteMarketingListingImage,
  fetchMarketingListingImages,
  setMarketingListingCover,
  signMarketingImagePaths,
  uploadMarketingListingImage,
} from '../../lib/services';
import type { MarketingListingImageRow } from '../../lib/marketingListingsSchema';
import { ServiceError } from '../../lib/services/serviceHelpers';
import { cn } from '../../lib/utils';

type Props = {
  listingId: string;
  coverPath: string | null;
  onCoverChange: (path: string | null) => void;
};

export function MarketingListingGallery({ listingId, coverPath, onCoverChange }: Props) {
  const { toast } = useToast();
  const [images, setImages] = useState<MarketingListingImageRow[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const rows = await fetchMarketingListingImages(listingId);
    setImages(rows);
    setUrls(await signMarketingImagePaths(rows.map((r) => r.storage_path)));
  }, [listingId]);

  useEffect(() => {
    load().catch(() => setImages([]));
  }, [load]);

  const fail = (err: unknown) =>
    toast({
      title: 'שגיאה בתמונות',
      description: err instanceof ServiceError ? err.message : 'הפעולה נכשלה.',
      variant: 'error',
    });

  const onUpload = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      let nextCover = coverPath;
      for (const file of Array.from(files)) {
        const row = await uploadMarketingListingImage(listingId, file);
        if (!nextCover) nextCover = row.storage_path;
      }
      onCoverChange(nextCover);
      await load();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const onSetCover = async (path: string) => {
    try {
      await setMarketingListingCover(listingId, path);
      onCoverChange(path);
    } catch (err) {
      fail(err);
    }
  };

  const onDelete = async (image: MarketingListingImageRow) => {
    try {
      await deleteMarketingListingImage(image, coverPath);
      const rest = images.filter((i) => i.id !== image.id);
      if (coverPath === image.storage_path) onCoverChange(rest[0]?.storage_path ?? null);
      await load();
    } catch (err) {
      fail(err);
    }
  };

  return (
    <section className="space-y-3 rounded-xl border border-border p-3" aria-label="גלריית תמונות">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold">גלריית תמונות ({images.length})</h4>
        <label
          className={cn(
            'inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-sm hover:bg-muted',
            busy && 'pointer-events-none opacity-60',
          )}
        >
          <ImagePlus className="h-4 w-4" aria-hidden />
          {busy ? 'מעלה...' : 'הוספת תמונות'}
          <input
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            data-testid="listing-gallery-input"
            onChange={(e) => {
              void onUpload(e.target.files);
              e.target.value = '';
            }}
          />
        </label>
      </div>
      {images.length === 0 ? (
        <p className="text-xs text-muted-foreground">אין תמונות. התמונה הראשונה תוגדר כתמונת שער.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {images.map((img) => {
            const isCover = img.storage_path === coverPath;
            return (
              <li
                key={img.id}
                className={cn(
                  'group relative overflow-hidden rounded-lg border',
                  isCover ? 'border-primary ring-2 ring-primary/40' : 'border-border',
                )}
              >
                {urls[img.storage_path] ? (
                  <img src={urls[img.storage_path]} alt="" className="aspect-[4/3] w-full object-cover" />
                ) : (
                  <div className="aspect-[4/3] w-full bg-muted" />
                )}
                {isCover ? (
                  <span
                    className="absolute start-1 top-1 rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold text-white"
                    data-testid="listing-cover-badge"
                  >
                    תמונת שער
                  </span>
                ) : null}
                <div className="flex justify-between gap-1 p-1">
                  {!isCover ? (
                    <Button type="button" size="sm" variant="ghost" onClick={() => onSetCover(img.storage_path)}>
                      <Star className="h-3.5 w-3.5" />
                      הגדר כשער
                    </Button>
                  ) : (
                    <span />
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label="מחיקת תמונה"
                    onClick={() => onDelete(img)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
