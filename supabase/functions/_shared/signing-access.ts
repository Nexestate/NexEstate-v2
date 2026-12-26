import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';

/** Evaluate the caller's JWT, never the service client's identity. */
export async function mayManageSigningLink(
  client: SupabaseClient,
  actorId: string,
  brokerId: string,
): Promise<boolean> {
  const active = await client.rpc('auth_uid_not_banned');
  if (active.error || active.data !== true) return false;
  if (actorId === brokerId) return true;
  const admin = await client.rpc('is_admin');
  return !admin.error && admin.data === true;
}

export function isPublicSigningToken(token: unknown): token is string {
  return typeof token === 'string' && token.trim().length > 0 && !token.startsWith('draft-');
}

export function signedPdfPath(link: Record<string, unknown>, preview = false): string | null {
  const id = String(link.id);
  const broker = String(link.broker_id);
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuid.test(id) || !uuid.test(broker)) return null;
  return preview ? `${broker}/preview/${id}.pdf` : `${broker}/${id}.pdf`;
}

export async function issueSignedPdfUrl(
  client: SupabaseClient,
  link: Record<string, unknown>,
  seconds: number,
  preview = false,
): Promise<string | null> {
  const path = signedPdfPath(link, preview);
  if (!path || (!preview && (link.status !== 'signed' || !link.signed_at))) return null;
  const { data, error } = await client.storage.from('signed-contracts').createSignedUrl(path, seconds);
  if (error || !data?.signedUrl) return null;
  const url = data.signedUrl;
  // The local Edge runtime addresses Kong by its Docker service name.
  if (!url.startsWith('http://kong:8000/storage/v1/object/sign/')) return url;
  const port = Deno.env.get('LOCAL_SUPABASE_API_PORT');
  if (!port || !/^\d{1,5}$/.test(port) || Number(port) < 1 || Number(port) > 65535) return null;
  return url.replace('http://kong:8000/', `http://127.0.0.1:${port}/`);
}
