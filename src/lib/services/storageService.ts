/**
 * Storage — תמונות נכס פרטיות (signed), מודעות מפורסמות (public bucket legacy), חוזים פרטיים.
 */

import {
  encodePrivatePropertyImageRef,
  parsePropertyImageRef,
  PRIVATE_BUCKET,
} from '../propertyImageRefs';
import { isDemoMode, requireSupabase, throwIfError, ServiceError } from './serviceHelpers';

export const STORAGE_BUCKETS = {
  propertyImages: 'property-images',
  propertyMediaPrivate: PRIVATE_BUCKET,
  signedContracts: 'signed-contracts',
  paymentProofs: 'payment-proofs',
  tenantDocuments: 'tenant-documents',
} as const;

export type StorageBucket = (typeof STORAGE_BUCKETS)[keyof typeof STORAGE_BUCKETS];

export type PropertyImageAccess = 'private' | 'public_listing';

function propertyMediaPath(propertyId: string, fileName: string): string {
  return `${propertyId}/${fileName}`;
}

function propertyPublishedPath(propertyId: string, fileName: string): string {
  return `published/${propertyId}/${fileName}`;
}

function signedContractPath(brokerId: string, signingLinkId: string, fileName: string): string {
  return `${brokerId}/${signingLinkId}/${fileName}`;
}

function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_');
}

export function getPropertyImagePublicUrl(path: string): string {
  if (isDemoMode()) {
    return path.startsWith('http') ? path : `/demo-images/${path}`;
  }
  const client = requireSupabase();
  const { data } = client.storage.from(STORAGE_BUCKETS.propertyImages).getPublicUrl(path);
  return data.publicUrl;
}

export async function resolvePropertyImageRef(ref: string, expiresIn = 3600): Promise<string> {
  if (!ref) return '';
  const parsed = parsePropertyImageRef(ref);
  if (parsed.kind === 'external' || parsed.kind === 'legacy-public') {
    return parsed.url;
  }
  if (parsed.kind === 'private') {
    if (isDemoMode()) return '/demo-images/placeholder.jpg';
    const client = requireSupabase();
    const { data, error } = await client.storage
      .from(STORAGE_BUCKETS.propertyMediaPrivate)
      .createSignedUrl(parsed.path, expiresIn);
    throwIfError(error);
    return data?.signedUrl ?? '';
  }
  return ref;
}

export async function getSignedContractUrl(path: string, expiresIn = 3600): Promise<string> {
  if (isDemoMode()) return path;
  const client = requireSupabase();
  const { data, error } = await client.storage
    .from(STORAGE_BUCKETS.signedContracts)
    .createSignedUrl(path, expiresIn);
  throwIfError(error);
  if (!data?.signedUrl) {
    throw new ServiceError('Failed to create signed URL', 'STORAGE_SIGNED_URL');
  }
  return data.signedUrl;
}

export async function uploadPropertyImageToStorage(
  propertyId: string,
  file: File,
  access: PropertyImageAccess,
): Promise<string> {
  if (isDemoMode()) {
    return access === 'private'
      ? encodePrivatePropertyImageRef(propertyId, `${propertyId}/demo.jpg`)
      : URL.createObjectURL(file);
  }

  const client = requireSupabase();
  const fileName = `${Date.now()}-${sanitizeFileName(file.name)}`;

  if (access === 'private') {
    const path = propertyMediaPath(propertyId, fileName);
    const { error: uploadError } = await client.storage
      .from(STORAGE_BUCKETS.propertyMediaPrivate)
      .upload(path, file, { upsert: false, contentType: file.type || 'application/octet-stream' });
    throwIfError(uploadError);
    return encodePrivatePropertyImageRef(propertyId, path);
  }

  const path = propertyPublishedPath(propertyId, fileName);
  const { error: uploadError } = await client.storage
    .from(STORAGE_BUCKETS.propertyImages)
    .upload(path, file, { upsert: false, contentType: file.type || 'application/octet-stream' });
  throwIfError(uploadError);
  return getPropertyImagePublicUrl(path);
}

export async function setPropertyImages(propertyId: string, imageRefs: string[]): Promise<void> {
  if (isDemoMode()) return;
  const client = requireSupabase();
  const { error } = await client.from('properties').update({ images: imageRefs }).eq('id', propertyId);
  throwIfError(error);
}

export type PropertyGalleryUploadResult = {
  refs: string[];
  failures: Array<{ fileName: string; message: string }>;
};

export async function uploadPropertyGallery(
  propertyId: string,
  files: File[],
  primaryIndex: number,
  access: PropertyImageAccess,
  extraUrls: string[] = [],
): Promise<PropertyGalleryUploadResult> {
  const uploaded: string[] = [];
  const failures: PropertyGalleryUploadResult['failures'] = [];
  for (const file of files) {
    try {
      uploaded.push(await uploadPropertyImageToStorage(propertyId, file, access));
    } catch (err) {
      failures.push({
        fileName: file.name,
        message: err instanceof ServiceError ? err.message : (err as Error).message,
      });
    }
  }
  let urls = [...uploaded];
  if (primaryIndex > 0 && primaryIndex < urls.length) {
    const [cover] = urls.splice(primaryIndex, 1);
    urls = [cover, ...urls];
  }
  const all = [...urls, ...extraUrls.filter(Boolean)];
  if (all.length) await setPropertyImages(propertyId, all);
  return { refs: all, failures };
}

const PUBLISHED_PREFIX = (propertyId: string) => `published/${propertyId}/`;

/** הסרת תמונות מודעה מ-bucket ציבורי לאחר הסרה מפרסום (לא נוגע ב-private). */
export async function revokePublishedListingMedia(propertyId: string): Promise<void> {
  if (isDemoMode()) return;
  const client = requireSupabase();
  const folder = PUBLISHED_PREFIX(propertyId);
  const { data: listed, error: listError } = await client.storage
    .from(STORAGE_BUCKETS.propertyImages)
    .list(`published/${propertyId}`, { limit: 200 });
  throwIfError(listError);
  const paths = (listed ?? []).map((o) => `${folder}${o.name}`);
  if (paths.length) {
    const { error: rmError } = await client.storage.from(STORAGE_BUCKETS.propertyImages).remove(paths);
    throwIfError(rmError);
  }
  const { data: row, error } = await client.from('properties').select('images').eq('id', propertyId).single();
  throwIfError(error);
  const current = (row?.images as string[] | null) ?? [];
  const next = current.filter((ref) => {
    if (ref.includes('nexestate-private:')) return true;
    if (ref.includes(`/published/${propertyId}/`)) return false;
    if (ref.startsWith('published/') && ref.includes(propertyId)) return false;
    return true;
  });
  if (next.length !== current.length) {
    await setPropertyImages(propertyId, next);
  }
}

/** @deprecated השתמשו ב-uploadPropertyGallery; נשמר לתאימות. */
export async function uploadPropertyImage(
  userId: string,
  propertyId: string,
  file: File,
): Promise<string> {
  void userId;
  const ref = await uploadPropertyImageToStorage(propertyId, file, 'private');
  await appendPropertyImage(propertyId, ref);
  return ref;
}

export async function deletePropertyImage(
  propertyId: string,
  imageRef: string,
): Promise<void> {
  if (isDemoMode()) return;

  const client = requireSupabase();
  const parsed = parsePropertyImageRef(imageRef);

  if (parsed.kind === 'private') {
    const { error } = await client.storage.from(STORAGE_BUCKETS.propertyMediaPrivate).remove([parsed.path]);
    throwIfError(error);
  } else if (parsed.kind === 'legacy-public') {
    const { error } = await client.storage.from(STORAGE_BUCKETS.propertyImages).remove([parsed.path]);
    throwIfError(error);
  }

  await removePropertyImage(propertyId, imageRef);
}

export async function uploadSignedContract(
  brokerId: string,
  signingLinkId: string,
  file: File | Blob,
  fileName = 'contract.pdf',
): Promise<string> {
  if (isDemoMode()) {
    return file instanceof File ? URL.createObjectURL(file) : 'demo-contract.pdf';
  }

  const client = requireSupabase();
  const path = signedContractPath(brokerId, signingLinkId, sanitizeFileName(fileName));

  const { error: uploadError } = await client.storage
    .from(STORAGE_BUCKETS.signedContracts)
    .upload(path, file, { upsert: true, contentType: 'application/pdf' });
  throwIfError(uploadError);

  const signedUrl = await getSignedContractUrl(path);

  const { error: dbError } = await client
    .from('signing_links')
    .update({ pdf_url: path })
    .eq('id', signingLinkId);
  throwIfError(dbError);

  return signedUrl;
}

export async function uploadPaymentProof(slug: string, file: File): Promise<string> {
  if (isDemoMode()) {
    return URL.createObjectURL(file);
  }

  const client = requireSupabase();
  const fileName = `${Date.now()}-${sanitizeFileName(file.name)}`;
  const path = `${slug}/${fileName}`;

  const { error: uploadError } = await client.storage
    .from(STORAGE_BUCKETS.paymentProofs)
    .upload(path, file, { upsert: false, contentType: file.type });
  throwIfError(uploadError);

  const { data } = client.storage.from(STORAGE_BUCKETS.paymentProofs).getPublicUrl(path);
  return data.publicUrl;
}

async function appendPropertyImage(propertyId: string, imageRef: string): Promise<void> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('properties')
    .select('images')
    .eq('id', propertyId)
    .single();
  throwIfError(error);

  const current = (data?.images as string[] | null) ?? [];
  const { error: updateError } = await client
    .from('properties')
    .update({ images: [...current, imageRef] })
    .eq('id', propertyId);
  throwIfError(updateError);
}

async function removePropertyImage(propertyId: string, imageRef: string): Promise<void> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('properties')
    .select('images')
    .eq('id', propertyId)
    .single();
  throwIfError(error);

  const current = (data?.images as string[] | null) ?? [];
  const { error: updateError } = await client
    .from('properties')
    .update({ images: current.filter((url) => url !== imageRef) })
    .eq('id', propertyId);
  throwIfError(updateError);
}