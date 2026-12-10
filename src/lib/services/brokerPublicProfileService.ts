import { isDemoMode, requireSupabase, ServiceError, throwIfError } from './serviceHelpers';

export type BrokerPublicProfileRow = {
  id: string;
  user_id: string;
  slug: string;
  headline: string | null;
  bio: string | null;
  specialties: string[];
  service_areas: string[];
  phone_public: string | null;
  email_public: string | null;
  whatsapp_e164: string | null;
  show_active_listings: boolean;
  show_property_videos: boolean;
  is_published: boolean;
  published_at: string | null;
  seo_title: string | null;
  seo_description: string | null;
};

export type PublicBrokerProfile = {
  id: string;
  broker_user_id: string;
  slug: string;
  headline: string | null;
  bio: string | null;
  specialties: string[];
  service_areas: string[];
  phone_public: string | null;
  email_public: string | null;
  whatsapp_e164: string | null;
  show_active_listings: boolean;
  show_property_videos: boolean;
  published_at: string | null;
  seo_title: string | null;
  seo_description: string | null;
  display_name: string | null;
};

function mapRow(row: Record<string, unknown>): BrokerPublicProfileRow {
  return {
    id: row.id as string,
    user_id: row.user_id as string,
    slug: row.slug as string,
    headline: (row.headline as string | null) ?? null,
    bio: (row.bio as string | null) ?? null,
    specialties: (row.specialties as string[]) ?? [],
    service_areas: (row.service_areas as string[]) ?? [],
    phone_public: (row.phone_public as string | null) ?? null,
    email_public: (row.email_public as string | null) ?? null,
    whatsapp_e164: (row.whatsapp_e164 as string | null) ?? null,
    show_active_listings: Boolean(row.show_active_listings),
    show_property_videos: Boolean(row.show_property_videos),
    is_published: Boolean(row.is_published),
    published_at: (row.published_at as string | null) ?? null,
    seo_title: (row.seo_title as string | null) ?? null,
    seo_description: (row.seo_description as string | null) ?? null,
  };
}

export function slugifyBrokerPublicSlug(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 50);
}

export async function fetchMyBrokerPublicProfile(): Promise<BrokerPublicProfileRow | null> {
  if (isDemoMode()) return null;
  const client = requireSupabase();
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) return null;
  const { data, error } = await client
    .from('broker_public_profiles')
    .select('*')
    .eq('user_id', user.id)
    .maybeSingle();
  if (error?.code === '42P01' || error?.code === 'PGRST205') return null;
  throwIfError(error);
  return data ? mapRow(data as Record<string, unknown>) : null;
}

export async function upsertMyBrokerPublicProfile(
  input: Omit<BrokerPublicProfileRow, 'id' | 'user_id' | 'published_at'> & {
    publish?: boolean;
  },
): Promise<BrokerPublicProfileRow> {
  if (isDemoMode()) throw new ServiceError('דמו', 'DEMO');
  const client = requireSupabase();
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) throw new ServiceError('לא מחובר', 'AUTH');

  const slug = slugifyBrokerPublicSlug(input.slug);
  if (slug.length < 3) throw new ServiceError('כתובת פרופיל קצרה מדי (לפחות 3 תווים).', 'VALIDATION');

  const payload = {
    user_id: user.id,
    slug,
    headline: input.headline?.trim() || null,
    bio: input.bio?.trim() || null,
    specialties: input.specialties ?? [],
    service_areas: input.service_areas ?? [],
    phone_public: input.phone_public?.trim() || null,
    email_public: input.email_public?.trim() || null,
    whatsapp_e164: input.whatsapp_e164?.trim() || null,
    show_active_listings: input.show_active_listings,
    show_property_videos: input.show_property_videos,
    is_published: Boolean(input.publish),
    published_at: input.publish ? new Date().toISOString() : null,
    seo_title: input.seo_title?.trim() || null,
    seo_description: input.seo_description?.trim() || null,
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await client
    .from('broker_public_profiles')
    .upsert(payload, { onConflict: 'user_id' })
    .select('*')
    .single();
  throwIfError(error);
  return mapRow(data as Record<string, unknown>);
}

export async function fetchPublicBrokerProfileBySlug(slug: string): Promise<PublicBrokerProfile | null> {
  if (isDemoMode()) return null;
  const client = requireSupabase();
  const { data, error } = await client
    .from('public_broker_profiles')
    .select('*')
    .eq('slug', slug)
    .maybeSingle();
  if (error || !data) return null;
  const row = data as Record<string, unknown>;
  return {
    id: row.id as string,
    broker_user_id: row.broker_user_id as string,
    slug: row.slug as string,
    headline: (row.headline as string | null) ?? null,
    bio: (row.bio as string | null) ?? null,
    specialties: (row.specialties as string[]) ?? [],
    service_areas: (row.service_areas as string[]) ?? [],
    phone_public: (row.phone_public as string | null) ?? null,
    email_public: (row.email_public as string | null) ?? null,
    whatsapp_e164: (row.whatsapp_e164 as string | null) ?? null,
    show_active_listings: Boolean(row.show_active_listings),
    show_property_videos: Boolean(row.show_property_videos),
    published_at: (row.published_at as string | null) ?? null,
    seo_title: (row.seo_title as string | null) ?? null,
    seo_description: (row.seo_description as string | null) ?? null,
    display_name: (row.display_name as string | null) ?? null,
  };
}

export async function submitBrokerProfileLead(input: {
  brokerUserId: string;
  name: string;
  phone?: string;
  email?: string;
  message?: string;
  sourceSlug?: string;
}): Promise<void> {
  if (isDemoMode()) return;
  const client = requireSupabase();
  const { error } = await client.rpc('submit_broker_profile_lead', {
    p_broker_user_id: input.brokerUserId,
    p_contact_name: input.name,
    p_contact_phone: input.phone ?? '',
    p_contact_email: input.email ?? '',
    p_message: input.message ?? '',
    p_source_slug: input.sourceSlug ?? null,
    p_metadata: {},
  });
  throwIfError(error);
}