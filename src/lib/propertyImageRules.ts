export const PROPERTY_IMAGE_MAX_BYTES = 8 * 1024 * 1024;
export const PROPERTY_IMAGE_MAX_COUNT = 24;
export const PROPERTY_IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp,image/heic,image/heif';

export function validatePropertyImageFile(file: File): string | null {
  if (!file.type.startsWith('image/') && !/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)) {
    return 'סוג קובץ לא נתמך. העלו JPEG, PNG או WebP.';
  }
  if (file.size > PROPERTY_IMAGE_MAX_BYTES) {
    return `הקובץ גדול מדי (מקסימום ${PROPERTY_IMAGE_MAX_BYTES / (1024 * 1024)}MB).`;
  }
  return null;
}