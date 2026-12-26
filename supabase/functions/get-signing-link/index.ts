import { issueSignedPdfUrl, isPublicSigningToken } from '../_shared/signing-access.ts';
import { jsonResponse, optionsResponse } from '../_shared/cors.ts';
import { toPublicSigningLink } from '../_shared/public-signing-link.ts';
import { createAdminClient } from '../_shared/supabase-admin.ts';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return optionsResponse();

  try {
    const { token } = await req.json();

    if (!isPublicSigningToken(token)) {
      return jsonResponse({ error: 'Token required' }, 400);
    }

    const supabase = createAdminClient();

    const { data: link, error } = await supabase
      .from('signing_links')
      .select('*')
      .eq('token', token)
      .maybeSingle();

    if (error || !link) {
      return jsonResponse({ error: 'Link not found' }, 404);
    }

    if (link.expires_at && new Date(link.expires_at) <= new Date() && link.status !== 'signed') {
      return jsonResponse({ error: 'Link expired' }, 410);
    }

    if (!['pending', 'sent', 'opened', 'signed'].includes(link.status)) {
      return jsonResponse({ error: 'Link not found' }, 404);
    }

    let property_title: string | undefined;
    let property_address: string | undefined;
    if (link.property_id && (link.show_address_before_signing || link.status === 'signed')) {
      const { data: prop } = await supabase
        .from('properties')
        .select('title, address')
        .eq('id', link.property_id as string)
        .maybeSingle();
      property_title = prop?.title ?? undefined;
      property_address = prop?.address ?? undefined;
    }

    // A stored URL can be stale or point outside this agreement. Only sign its canonical object.
    const pdf_url = await issueSignedPdfUrl(supabase, link, 300);
    const sanitized = toPublicSigningLink({ ...link, pdf_url }, {
      property_title,
      property_address,
    });

    return jsonResponse({ link: sanitized });
  } catch (err) {
    console.error(err);
    return jsonResponse({ error: 'Internal error' }, 500);
  }
});
