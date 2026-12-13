import { jsonResponse, optionsResponse } from '../_shared/cors.ts';
import { createAdminClient } from '../_shared/supabase-admin.ts';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return optionsResponse();

  try {
    const { token } = await req.json();

    if (!token) {
      return jsonResponse({ error: 'Token required' }, 400);
    }

    const supabase = createAdminClient();

    const { data: link, error } = await supabase
      .from('signing_links')
      .select('*')
      .eq('token', token)
      .single();

    if (error || !link) {
      return jsonResponse({ error: 'Link not found' }, 404);
    }

    if (link.expires_at && new Date(link.expires_at) < new Date() && link.status !== 'signed') {
      return jsonResponse({ error: 'Link expired' }, 410);
    }

    const sanitized = { ...link } as Record<string, unknown>;

    if (link.property_id) {
      const { data: prop } = await supabase
        .from('properties')
        .select('title, address')
        .eq('id', link.property_id as string)
        .maybeSingle();
      if (prop?.title) sanitized.property_title = prop.title;
      if (!sanitized.property_address && prop?.address) sanitized.property_address = prop.address;
    }
    if (!sanitized.property_address && sanitized.exact_address) {
      sanitized.property_address = sanitized.exact_address;
    }
    if (sanitized.status !== 'signed' && !sanitized.show_address_before_signing) {
      sanitized.exact_address = null;
    }
    if (sanitized.status !== 'signed') {
      sanitized.hidden_details = null;
    }

    return jsonResponse({ link: sanitized });
  } catch (err) {
    console.error(err);
    return jsonResponse({ error: 'Internal error' }, 500);
  }
});
