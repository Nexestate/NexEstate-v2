import { BROKER_PUBLIC_MEDIA_BUCKET, resolveBrokerPublicMediaUrl } from './publicProfileMediaUrls';
import { slugifyBrokerPublicSlug } from './brokerPublicProfileService';
import { isDemoMode, requireSupabase, ServiceError, throwIfError } from './serviceHelpers';

export type AgencyPublicProfileRow = {
  id: string;
  owner_user_id: string;
  slug: string;
  agency_name: string;
  headline: string | null;
  bio: string | null;
  specialties: string[];
  service_areas: string[];
  phone_public: string | null;
  email_public: string | null;
  whatsapp_e164: string | null;
  website_url: string | null;
  logo_storage_path: string | null;
  cover_storage_path: string | null;
  is_published: boolean;
  published_at: string | null;
  seo_title: string | null;
  seo_description: string | null;
};

export type PublicAgencyProfile = {
  id: string;
  owner_user_id: string;
  slug: string;
  agency_name: string;
  headline: string | null;
  bio: string | null;
  specialties: string[];
  service_areas: string[];
  phone_public: string | null;
  email_public: string | null;
  whatsapp_e164: string | null;
  website_url: string | null;
  logo_url: string | null;
  cover_url: string | null;
  published_at: string | null;
  seo_title: string | null;
  seo_description: string | null;
};

function mapRow(row: Record<string, unknown>): AgencyPublicProfileRow {
  return {
    id: row.id as string,
    owner_user_id: row.owner_user_id as string,
    slug: row.slug as string,
    agency_name: row.agency_name as string,
    headline: (row.headline as string | null) ?? null,
    bio: (row.bio as string | null) ?? null,
    specialties: (row.specialties as string[]) ?? [],
    service_areas: (row.service_areas as string[]) ?? [],
    phone_public: (row.phone_public as string | null) ?? null,
    email_public: (row.email_public as string | null) ?? null,
    whatsapp_e164: (row.whatsapp_e164 as string | null) ?? null,
    website_url: (row.website_url as string | null) ?? null,
    logo_storage_path: (row.logo_storage_path as string | null) ?? null,
    cover_storage_path: (row.cover_storage_path as string | null) ?? null,
    is_published: Boolean(row.is_published),
    published_at: (row.published_at as string | null) ?? null,
    seo_title: (row.seo_title as string | null) ?? null,
    seo_description: (row.seo_description as string | null) ?? null,
  };
}

export async function fetchMyAgencyPublicProfile(): Promise<AgencyPublicProfileRow | null> {
  if (isDemoMode()) return null;
  const client = requireSupabase();
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) return null;
  const { data, error } = await client
    .from('agency_public_profiles')
    .select('*')
    .eq('owner_user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error?.code === '42P01' || error?.code === 'PGRST205') return null;
  throwIfError(error);
  return data ? mapRow(data as Record<string, unknown>) : null;
}

export async function upsertMyAgencyPublicProfile(
  input: Omit<AgencyPublicProfileRow, 'id' | 'owner_user_id' | 'published_at'> & { publish?: boolean },
): Promise<AgencyPublicProfileRow> {
  if (isDemoMode()) throw new ServiceError('דמו', 'DEMO');
  const client = requireSupabase();
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) throw new ServiceError('לא מחובר', 'AUTH');
  const slug = slugifyBrokerPublicSlug(input.slug);
  if (slug.length < 3) throw new ServiceError('כתובת קצרה מדי.', 'VALIDATION');

  const payload = {
    owner_user_id: user.id,
    slug,
    agency_name: input.agency_name.trim(),
    headline: input.headline?.trim() || null,
    bio: input.bio?.trim() || null,
    specialties: input.specialties ?? [],
    service_areas: input.service_areas ?? [],
    phone_public: input.phone_public?.trim() || null,
    email_public: input.email_public?.trim() || null,
    whatsapp_e164: input.whatsapp_e164?.trim() || null,
    website_url: input.website_url?.trim() || null,
    logo_storage_path: input.logo_storage_path ?? null,
    cover_storage_path: input.cover_storage_path ?? null,
    is_published: Boolean(input.publish),
    published_at: input.publish ? new Date().toISOString() : null,
    seo_title: input.seo_title?.trim() || null,
    seo_description: input.seo_description?.trim() || null,
    updated_at: new Date().toISOString(),
  };

  const existing = await fetchMyAgencyPublicProfile();
  if (existing) {
    const { data, error } = await client
      .from('agency_public_profiles')
      .update(payload)
      .eq('id', existing.id)
      .select('*')
      .single();
    throwIfError(error);
    return mapRow(data as Record<string, unknown>);
  }
  const { data, error } = await client.from('agency_public_profiles').insert(payload).select('*').single();
  throwIfError(error);
  return mapRow(data as Record<string, unknown>);
}

export async function fetchPublicAgencyProfileBySlug(slug: string): Promise<PublicAgencyProfile | null> {
  if (isDemoMode()) return null;
  const client = requireSupabase();
  const { data, error } = await client
    .from('public_agency_profiles')
    .select('*')
    .eq('slug', slug)
    .maybeSingle();
  if (error || !data) return null;
  const row = data as Record<string, unknown>;
  return {
    id: row.id as string,
    owner_user_id: row.owner_user_id as string,
    slug: row.slug as string,
    agency_name: row.agency_name as string,
    headline: (row.headline as string | null) ?? null,
    bio: (row.bio as string | null) ?? null,
    specialties: (row.specialties as string[]) ?? [],
    service_areas: (row.service_areas as string[]) ?? [],
    phone_public: (row.phone_public as string | null) ?? null,
    email_public: (row.email_public as string | null) ?? null,
    whatsapp_e164: (row.whatsapp_e164 as string | null) ?? null,
    website_url: (row.website_url as string | null) ?? null,
    logo_url: await resolveBrokerPublicMediaUrl((row.logo_storage_path as string | null) ?? null),
    cover_url: await resolveBrokerPublicMediaUrl((row.cover_storage_path as string | null) ?? null),
    published_at: (row.published_at as string | null) ?? null,
    seo_title: (row.seo_title as string | null) ?? null,
    seo_description: (row.seo_description as string | null) ?? null,
  };
}

export async function uploadAgencyPublicMedia(file: File, kind: 'logo' | 'cover'): Promise<string> {
  if (isDemoMode()) throw new ServiceError('דמו', 'DEMO');
  const client = requireSupabase();
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) throw new ServiceError('לא מחובר', 'AUTH');
  const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
  const path = `${user.id}/agency-${kind}.${ext}`;
  const { error } = await client.storage.from(BROKER_PUBLIC_MEDIA_BUCKET).upload(path, file, {
    upsert: true,
    contentType: file.type,
  });
  throwIfError(error);
  return path;
}

export async function submitAgencyProfileLead(input: {
  agencyProfileId: string;
  name: string;
  phone?: string;
  email?: string;
  message?: string;
  sourceSlug?: string;
}): Promise<void> {
  if (isDemoMode()) return;
  const client = requireSupabase();
  const { error } = await client.rpc('submit_agency_profile_lead', {
    p_agency_profile_id: input.agencyProfileId,
    p_contact_name: input.name,
    p_contact_phone: input.phone ?? '',
    p_contact_email: input.email ?? '',
    p_message: input.message ?? '',
    p_source_slug: input.sourceSlug ?? null,
  });
  throwIfError(error);
}