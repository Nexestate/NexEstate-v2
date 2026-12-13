import { readSignedCopyDelivery } from './signed-copy-delivery.ts';

/** Fields safe to expose on the unauthenticated public signing page. */
export function toPublicSigningLink(
  row: Record<string, unknown>,
  extras?: { property_title?: string; property_address?: string },
): Record<string, unknown> {
  const signed = row.status === 'signed' || Boolean(row.signed_at);
  const showAddress =
    signed || Boolean(row.show_address_before_signing) || Boolean(extras?.property_address);

  const out: Record<string, unknown> = {
    id: row.id,
    token: row.token,
    client_name: row.client_name,
    client_phone: row.client_phone ?? null,
    client_email: row.client_email ?? null,
    agreement_type: row.agreement_type,
    commission_percent: row.commission_percent ?? null,
    commission_type: row.commission_type ?? null,
    minimum_commission: row.minimum_commission ?? null,
    deal_type: row.deal_type ?? null,
    property_id: row.property_id ?? null,
    property_description: row.property_description ?? null,
    property_title: extras?.property_title ?? row.property_title ?? null,
    property_address: showAddress
      ? extras?.property_address ?? row.property_address ?? row.exact_address ?? null
      : null,
    exact_address:
      signed || row.show_address_before_signing ? row.exact_address ?? null : null,
    document_title: row.document_title ?? null,
    broker_name: row.broker_name ?? null,
    status: row.status,
    signed_at: row.signed_at ?? null,
    expires_at: row.expires_at ?? null,
    pdf_url: signed ? row.pdf_url ?? null : null,
    price: row.price ?? null,
    payment_days: row.payment_days ?? null,
    valid_days: row.valid_days ?? null,
    show_address_before_signing: row.show_address_before_signing ?? false,
  };

  if (signed) {
    const delivery = readSignedCopyDelivery(row.hidden_details);
    out.signer_copy_delivery_status = delivery?.client?.status ?? null;
  }

  return out;
}