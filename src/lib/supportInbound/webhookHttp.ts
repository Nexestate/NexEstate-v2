/** Minimal provider-facing webhook JSON — no email body, sender, or attachments. */
export type SupportInboundWebhookResponse = {
  ok: boolean;
  outcome: string;
  eventId: string | null;
};

export function inboundWebhookResponse(input: {
  ok: boolean;
  outcome: string;
  eventId?: string | null;
}): SupportInboundWebhookResponse {
  return {
    ok: input.ok,
    outcome: input.outcome,
    eventId: input.eventId ?? null,
  };
}
