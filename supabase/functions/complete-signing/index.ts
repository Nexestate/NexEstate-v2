import { jsonResponse, optionsResponse } from '../_shared/cors.ts';
import { generateAndStoreAgreementPdf, refreshSignedPdfDownloadUrl } from '../_shared/agreement-pdf.ts';
import {
  getSignedAgreementBrokerEmail,
  getSignedAgreementClientEmail,
} from '../_shared/email-templates.ts';
import {
  mapProviderToDeliveryStatus,
  mergeSignedCopyDelivery,
  readSignedCopyDelivery,
  type SignedCopyDeliveryMeta,
} from '../_shared/signed-copy-delivery.ts';
import { appBaseUrl, sendResendEmail } from '../_shared/resend.ts';
import { createAdminClient } from '../_shared/supabase-admin.ts';

interface SignaturePayload {
  token: string;
  client_name: string;
  client_phone: string;
  client_email?: string;
  signature_data: string;
  signer_id_number?: string;
  signer_company_name?: string;
  signer_address?: string;
}

async function enrichPropertyFields(
  supabase: ReturnType<typeof createAdminClient>,
  row: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const out = { ...row };
  if (out.property_id) {
    const { data: prop } = await supabase
      .from('properties')
      .select('title, address')
      .eq('id', out.property_id as string)
      .maybeSingle();
    if (prop?.title) out.property_title = prop.title;
    if (!out.property_address && prop?.address) out.property_address = prop.address;
  }
  if (!out.property_address && out.exact_address) {
    out.property_address = out.exact_address;
  }
  return out;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return optionsResponse();

  try {
    const payload: SignaturePayload = await req.json();
    const {
      token,
      client_name,
      client_phone,
      client_email,
      signature_data,
      signer_id_number,
      signer_company_name,
      signer_address,
    } = payload;

    if (!token || !client_name || !client_phone || !signature_data) {
      return jsonResponse({ error: 'Missing required fields' }, 400);
    }

    const supabase = createAdminClient();

    const { data: link, error: fetchError } = await supabase
      .from('signing_links')
      .select('*')
      .eq('token', token)
      .single();

    if (fetchError || !link) {
      return jsonResponse({ error: 'Invalid or expired signing link' }, 404);
    }

    if (link.status === 'signed') {
      return jsonResponse({ error: 'This agreement has already been signed' }, 400);
    }

    if (link.expires_at && new Date(link.expires_at) < new Date()) {
      return jsonResponse({ error: 'Link expired' }, 410);
    }

    const signedAt = new Date().toISOString();
    const { data: updatedLink, error: updateError } = await supabase
      .from('signing_links')
      .update({
        status: 'signed',
        client_name,
        client_phone,
        client_email: client_email || null,
        signer_id_number: signer_id_number || null,
        signer_company_name: signer_company_name || null,
        signer_address: signer_address || null,
        signature_data: { image: signature_data },
        signed_at: signedAt,
      })
      .eq('id', link.id)
      .eq('token', token)
      .is('signed_at', null)
      .in('status', ['pending', 'sent'])
      .select()
      .maybeSingle();

    if (updateError) {
      return jsonResponse({ error: 'Failed to save signature' }, 500);
    }
    if (!updatedLink) {
      return jsonResponse({ error: 'This agreement has already been signed or was revised' }, 409);
    }

    let pdfUrl: string | null = null;
  let deliveryMeta: SignedCopyDeliveryMeta = {
      broker: { status: 'preparing' },
      client: { status: 'preparing' },
    };

    try {
      pdfUrl = await generateAndStoreAgreementPdf(
        supabase,
        updatedLink as Record<string, unknown>,
      );
    } catch (pdfErr) {
      console.error('complete-signing PDF:', pdfErr);
    }

    deliveryMeta = {
      broker: {
        status: pdfUrl ? 'pending_send' : 'preparing',
      },
      client: {
        status: pdfUrl ? 'pending_send' : 'preparing',
      },
    };

    let hidden_details = mergeSignedCopyDelivery(updatedLink.hidden_details, deliveryMeta);
    await supabase.from('signing_links').update({ hidden_details }).eq('id', updatedLink.id);

    const agreementLink = `${appBaseUrl()}/sign/${token}`;
    if (pdfUrl) {
      pdfUrl = await refreshSignedPdfDownloadUrl(supabase, {
        ...updatedLink,
        pdf_url: pdfUrl,
      }) ?? pdfUrl;
    }
    const pdfDownloadLink = pdfUrl || undefined;

    const dealType = String(updatedLink.deal_type || 'sale');
    const propertyDescription = String(
      updatedLink.property_description ||
        updatedLink.exact_address ||
        updatedLink.property_address ||
        'נכס',
    );
    const signedAtDisplay = new Date(signedAt).toLocaleString('he-IL');

    let brokerEmail: string | null = null;
    let brokerName = updatedLink.broker_name || 'מתווך';
    if (updatedLink.broker_id) {
      const { data: broker } = await supabase
        .from('profiles')
        .select('email, full_name')
        .eq('id', updatedLink.broker_id)
        .maybeSingle();
      brokerEmail = broker?.email?.trim() || null;
      brokerName = broker?.full_name || brokerName;
    }

    const clientEmailTrimmed = client_email?.trim() || null;

    if (!brokerEmail) {
      deliveryMeta.broker = { status: 'no_email', at: new Date().toISOString() };
    } else if (!pdfDownloadLink) {
      deliveryMeta.broker = { status: 'preparing', email: brokerEmail };
    } else {
      const brokerSend = await sendResendEmail({
        to: brokerEmail,
        subject: `הסכם נחתם — ${client_name}`,
        html: getSignedAgreementBrokerEmail({
          brokerName,
          clientName: client_name,
          clientPhone: client_phone,
          clientEmail: client_email,
          propertyDescription,
          dealType,
          signedAt: signedAtDisplay,
          agreementLink,
          pdfDownloadLink,
        }),
      });
      deliveryMeta.broker = {
        ...mapProviderToDeliveryStatus(brokerSend),
        email: brokerEmail,
      };
    }

    if (!clientEmailTrimmed) {
      deliveryMeta.client = { status: 'no_email', at: new Date().toISOString() };
    } else if (!pdfDownloadLink) {
      deliveryMeta.client = { status: 'preparing', email: clientEmailTrimmed };
    } else {
      const clientSend = await sendResendEmail({
        to: clientEmailTrimmed,
        subject: 'אישור חתימה — העתק הסכם חתום — NexEstate',
        html: getSignedAgreementClientEmail({
          clientName: client_name,
          brokerName,
          propertyDescription,
          dealType,
          signedAt: signedAtDisplay,
          agreementLink,
          pdfDownloadLink,
        }),
      });
      deliveryMeta.client = {
        ...mapProviderToDeliveryStatus(clientSend),
        email: clientEmailTrimmed,
      };
    }

    hidden_details = mergeSignedCopyDelivery(updatedLink.hidden_details, deliveryMeta);
    await supabase.from('signing_links').update({ hidden_details }).eq('id', updatedLink.id);

    const enriched = await enrichPropertyFields(supabase, {
      ...updatedLink,
      pdf_url: pdfUrl,
      hidden_details,
    });

    const snapshot = {
      id: enriched.id,
      token,
      status: enriched.status,
      signed_at: enriched.signed_at,
      client_name: enriched.client_name,
      client_phone: enriched.client_phone,
      client_email: enriched.client_email,
      agreement_type: enriched.agreement_type,
      property_id: enriched.property_id,
      property_description: enriched.property_description,
      property_address: enriched.property_address,
      property_title: enriched.property_title,
      document_title: enriched.document_title,
      pdf_url: pdfUrl,
      signed_copy_delivery: readSignedCopyDelivery(hidden_details),
      hidden_details,
    };

    return jsonResponse({
      success: true,
      message: 'Agreement signed successfully',
      data: snapshot,
    });
  } catch (err) {
    console.error(err);
    return jsonResponse({ error: 'Internal error' }, 500);
  }
});