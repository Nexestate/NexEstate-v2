import type { MarketingVideoRole } from '../marketingVideoRules';
import {
  MARKETING_VIDEO_BUCKET,
  MARKETING_VIDEO_MAX_COUNT,
  validateMarketingVideoFile,
} from '../marketingVideoRules';
import { isDemoMode, requireSupabase, ServiceError, throwIfError } from './serviceHelpers';

export type MarketingListingVideoRow = {
  id: string;
  listing_id: string;
  storage_path: string;
  poster_storage_path: string | null;
  title: string | null;
  description: string | null;
  video_role: MarketingVideoRole;
  sort_order: number;
  file_size_bytes: number | null;
  mime_type: string | null;
  duration_seconds: number | null;
  status: 'uploading' | 'ready' | 'failed';
  error_message: string | null;
  reel_primary: boolean;
};

function mapVideo(row: Record<string, unknown>): MarketingListingVideoRow {
  return {
    id: row.id as string,
    listing_id: row.listing_id as string,
    storage_path: row.storage_path as string,
    poster_storage_path: (row.poster_storage_path as string | null) ?? null,
    title: (row.title as string | null) ?? null,
    description: (row.description as string | null) ?? null,
    video_role: row.video_role as MarketingVideoRole,
    sort_order: Number(row.sort_order ?? 0),
    file_size_bytes: row.file_size_bytes != null ? Number(row.file_size_bytes) : null,
    mime_type: (row.mime_type as string | null) ?? null,
    duration_seconds: row.duration_seconds != null ? Number(row.duration_seconds) : null,
    status: row.status as MarketingListingVideoRow['status'],
    error_message: (row.error_message as string | null) ?? null,
    reel_primary: Boolean(row.reel_primary),
  };
}

function sanitizeName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_');
}

const STORAGE_RETRY_ATTEMPTS = 3;

async function storageUploadWithRetry(
  client: ReturnType<typeof requireSupabase>,
  path: string,
  file: File,
  contentType: string,
): Promise<void> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < STORAGE_RETRY_ATTEMPTS; attempt++) {
    if (attempt > 0) {
      await new Promise((r) => setTimeout(r, 400 * attempt));
    }
    const { error } = await client.storage.from(MARKETING_VIDEO_BUCKET).upload(path, file, {
      upsert: false,
      contentType,
    });
    if (!error) return;
    lastErr = error;
  }
  throw lastErr;
}

async function removeStorageQuiet(
  client: ReturnType<typeof requireSupabase>,
  paths: string[],
): Promise<void> {
  if (!paths.length) return;
  await client.storage.from(MARKETING_VIDEO_BUCKET).remove(paths);
}

/** Drop stuck uploading rows with no matching storage object (best-effort). */
export async function cleanupFailedMarketingListingVideos(listingId: string): Promise<void> {
  if (isDemoMode()) return;
  const client = requireSupabase();
  const { data } = await client
    .from('marketing_listing_videos')
    .select('id, storage_path, status')
    .eq('listing_id', listingId)
    .in('status', ['failed', 'uploading']);
  for (const row of data ?? []) {
    const r = row as { id: string; storage_path: string; status: string };
    const { data: listed } = await client.storage.from(MARKETING_VIDEO_BUCKET).list(listingId);
    const base = r.storage_path.split('/').pop();
    const exists = (listed ?? []).some((o) => o.name === base);
    if (r.status === 'failed' || (r.status === 'uploading' && !exists)) {
      await removeStorageQuiet(client, [r.storage_path]);
      await client.from('marketing_listing_videos').delete().eq('id', r.id);
    }
  }
}

function duplicateReadyVideo(
  rows: { status: string; file_size_bytes: number | null; mime_type: string | null; title: string | null }[],
  file: File,
  title?: string | null,
): boolean {
  const label = (title?.trim() || file.name).toLowerCase();
  return rows.some((r) => {
    if (r.status !== 'ready') return false;
    return (
      r.file_size_bytes === file.size &&
      (r.mime_type ?? '') === (file.type || '') &&
      (r.title ?? '').toLowerCase() === label
    );
  });
}

export async function fetchMarketingListingVideos(listingId: string): Promise<MarketingListingVideoRow[]> {
  if (isDemoMode()) return [];
  const client = requireSupabase();
  const { data, error } = await client
    .from('marketing_listing_videos')
    .select('*')
    .eq('listing_id', listingId)
    .order('sort_order', { ascending: true });
  if (error?.code === '42P01' || error?.code === 'PGRST205') return [];
  throwIfError(error);
  return (data ?? []).map((r) => mapVideo(r as Record<string, unknown>));
}

export function marketingListingVideoPublicUrl(storagePath: string): string {
  if (isDemoMode()) return '/demo-images/placeholder.jpg';
  const client = requireSupabase();
  const { data } = client.storage.from(MARKETING_VIDEO_BUCKET).getPublicUrl(storagePath);
  return data.publicUrl;
}

/** נגיש גם לאנונימיים למודעות מפורסמות דרך מדיניות storage. */
export function marketingListingVideoSrc(storagePath: string): string {
  return marketingListingVideoPublicUrl(storagePath);
}

export type UploadMarketingVideoInput = {
  listingId: string;
  file: File;
  posterFile?: File | null;
  title?: string;
  description?: string;
  videoRole?: MarketingVideoRole;
  reelPrimary?: boolean;
  sortOrder?: number;
};

export async function uploadMarketingListingVideo(
  input: UploadMarketingVideoInput,
): Promise<MarketingListingVideoRow> {
  if (isDemoMode()) throw new ServiceError('דמו', 'DEMO');
  const err = validateMarketingVideoFile(input.file);
  if (err) throw new ServiceError(err, 'VALIDATION');
  const client = requireSupabase();
  const { data: existingRows, error: countErr } = await client
    .from('marketing_listing_videos')
    .select('id, status, file_size_bytes, mime_type, title')
    .eq('listing_id', input.listingId);
  throwIfError(countErr);
  const rows = (existingRows ?? []) as {
    id: string;
    status: string;
    file_size_bytes: number | null;
    mime_type: string | null;
    title: string | null;
  }[];
  if (duplicateReadyVideo(rows, input.file, input.title)) {
    throw new ServiceError('סרטון זהה כבר קיים במודעה.', 'VALIDATION');
  }
  const activeCount = rows.filter((r) => r.status !== 'failed').length;
  if (activeCount >= MARKETING_VIDEO_MAX_COUNT) {
    throw new ServiceError(
      `ניתן להעלות עד ${MARKETING_VIDEO_MAX_COUNT} סרטונים למודעה.`,
      'VALIDATION',
    );
  }
  const ext = input.file.name.split('.').pop()?.toLowerCase() || 'mp4';
  const storagePath = `${input.listingId}/${crypto.randomUUID()}.${ext}`;
  const { data: rowInsert, error: insErr } = await client
    .from('marketing_listing_videos')
    .insert({
      listing_id: input.listingId,
      storage_path: storagePath,
      title: input.title?.trim() || null,
      description: input.description?.trim() || null,
      video_role: input.videoRole ?? 'primary',
      reel_primary: Boolean(input.reelPrimary),
      sort_order: input.sortOrder ?? 0,
      file_size_bytes: input.file.size,
      mime_type: input.file.type || `video/${ext}`,
      status: 'uploading',
    })
    .select('*')
    .single();
  throwIfError(insErr);
  const videoId = (rowInsert as { id: string }).id;

  try {
    await storageUploadWithRetry(
      client,
      storagePath,
      input.file,
      input.file.type || 'video/mp4',
    );

    let posterPath: string | null = null;
    if (input.posterFile && input.posterFile.type.startsWith('image/')) {
      posterPath = `${input.listingId}/${videoId}-poster.${sanitizeName(input.posterFile.name.split('.').pop() || 'jpg')}`;
      const { error: pErr } = await client.storage.from(MARKETING_VIDEO_BUCKET).upload(posterPath, input.posterFile, {
        upsert: true,
        contentType: input.posterFile.type,
      });
      if (pErr) posterPath = null;
    }

    const { data: updated, error: updErr } = await client
      .from('marketing_listing_videos')
      .update({
        status: 'ready',
        poster_storage_path: posterPath,
        error_message: null,
      })
      .eq('id', videoId)
      .select('*')
      .single();
    throwIfError(updErr);
    return mapVideo(updated as Record<string, unknown>);
  } catch (e) {
    const message = e instanceof Error ? e.message : 'העלאה נכשלה';
    await removeStorageQuiet(client, [storagePath]);
    await client.from('marketing_listing_videos').update({ status: 'failed', error_message: message }).eq('id', videoId);
    throw new ServiceError(message, 'UPLOAD_FAILED');
  }
}

export async function replaceMarketingListingVideo(
  videoId: string,
  file: File,
  meta?: Pick<UploadMarketingVideoInput, 'title' | 'description' | 'videoRole' | 'reelPrimary' | 'posterFile'>,
): Promise<MarketingListingVideoRow> {
  if (isDemoMode()) throw new ServiceError('דמו', 'DEMO');
  const err = validateMarketingVideoFile(file);
  if (err) throw new ServiceError(err, 'VALIDATION');
  const client = requireSupabase();
  const { data: existing, error } = await client
    .from('marketing_listing_videos')
    .select('*')
    .eq('id', videoId)
    .single();
  throwIfError(error);
  const old = mapVideo(existing as Record<string, unknown>);
  const ext = file.name.split('.').pop()?.toLowerCase() || 'mp4';
  const newPath = `${old.listing_id}/${crypto.randomUUID()}.${ext}`;
  await client
    .from('marketing_listing_videos')
    .update({ status: 'uploading', error_message: null, storage_path: newPath })
    .eq('id', videoId);
  try {
    await storageUploadWithRetry(client, newPath, file, file.type || 'video/mp4');
    const { data: updated, error: updErr } = await client
      .from('marketing_listing_videos')
      .update({
        status: 'ready',
        file_size_bytes: file.size,
        mime_type: file.type || `video/${ext}`,
        title: meta?.title?.trim() ?? old.title,
        description: meta?.description?.trim() ?? old.description,
        video_role: meta?.videoRole ?? old.video_role,
        reel_primary: meta?.reelPrimary ?? old.reel_primary,
        error_message: null,
      })
      .eq('id', videoId)
      .select('*')
      .single();
    throwIfError(updErr);
    const paths = [old.storage_path];
    if (old.poster_storage_path) paths.push(old.poster_storage_path);
    await removeStorageQuiet(client, paths);
    return mapVideo(updated as Record<string, unknown>);
  } catch (e) {
    const message = e instanceof Error ? e.message : 'החלפת סרטון נכשלה';
    await removeStorageQuiet(client, [newPath]);
    await client
      .from('marketing_listing_videos')
      .update({
        status: 'failed',
        error_message: message,
        storage_path: old.storage_path,
      })
      .eq('id', videoId);
    throw new ServiceError(message, 'UPLOAD_FAILED');
  }
}

export async function retryMarketingListingVideoUpload(
  videoId: string,
  file: File,
): Promise<MarketingListingVideoRow> {
  const client = requireSupabase();
  const { data } = await client.from('marketing_listing_videos').select('listing_id').eq('id', videoId).single();
  if (!data) throw new ServiceError('סרטון לא נמצא', 'NOT_FOUND');
  return replaceMarketingListingVideo(videoId, file);
}

export async function deleteMarketingListingVideo(videoId: string): Promise<void> {
  if (isDemoMode()) return;
  const client = requireSupabase();
  const { data, error } = await client
    .from('marketing_listing_videos')
    .select('storage_path, poster_storage_path')
    .eq('id', videoId)
    .maybeSingle();
  throwIfError(error);
  if (!data) return;
  const paths = [data.storage_path as string];
  if (data.poster_storage_path) paths.push(data.poster_storage_path as string);
  await client.storage.from(MARKETING_VIDEO_BUCKET).remove(paths);
  await client.from('marketing_listing_videos').delete().eq('id', videoId);
}

export async function patchMarketingListingVideo(
  videoId: string,
  patch: {
    title?: string;
    description?: string;
    video_role?: MarketingVideoRole;
    reel_primary?: boolean;
    sort_order?: number;
  },
): Promise<void> {
  if (isDemoMode()) return;
  const client = requireSupabase();
  const { error } = await client.from('marketing_listing_videos').update(patch).eq('id', videoId);
  throwIfError(error);
}

export async function reorderMarketingListingVideos(
  listingId: string,
  orderedIds: string[],
): Promise<void> {
  if (isDemoMode()) return;
  const client = requireSupabase();
  await Promise.all(
    orderedIds.map((id, index) =>
      client.from('marketing_listing_videos').update({ sort_order: index }).eq('id', id).eq('listing_id', listingId),
    ),
  );
}

export async function revokeMarketingListingVideos(listingId: string): Promise<void> {
  if (isDemoMode()) return;
  const client = requireSupabase();
  const { error } = await client.rpc('revoke_marketing_listing_videos', { p_listing_id: listingId });
  throwIfError(error);
}