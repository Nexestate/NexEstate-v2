import type { AiLeaseQueueItem } from './mockProcessingPipeline';

export type LeaseImportEntryContext = {
  propertyId?: string | null;
  unitId?: string | null;
  tenantId?: string | null;
  annexFor?: string | null;
  returnTo?: string | null;
  view?: 'drafts';
};

/** Only in-app broker paths are accepted, so `returnTo` cannot become an open redirect. */
export function safeReturnTo(raw: string | null | undefined): string | null {
  if (!raw) return null;
  if (!raw.startsWith('/broker/') || raw.startsWith('//') || raw.includes('\\') || /[\r\n]/.test(raw)) return null;
  return raw;
}

export function leaseImportHref(ctx: LeaseImportEntryContext = {}): string {
  const params = new URLSearchParams();
  if (ctx.propertyId) params.set('property', ctx.propertyId);
  if (ctx.unitId) params.set('unit', ctx.unitId);
  if (ctx.tenantId) params.set('tenant', ctx.tenantId);
  if (ctx.annexFor) params.set('annexFor', ctx.annexFor);
  const back = safeReturnTo(ctx.returnTo);
  if (back) params.set('returnTo', back);
  if (ctx.view) params.set('view', ctx.view);
  const qs = params.toString();
  return qs ? `/broker/lease-import?${qs}` : '/broker/lease-import';
}

export function importDraftPropertyId(item: AiLeaseQueueItem): string | null {
  return item.matchOverrides?.property_id ?? item.match?.refs.property_id ?? item.contextPropertyId ?? null;
}

/** Unfinished imports kept on this device; when a property is given, only drafts linked to it. */
export function countImportDrafts(items: AiLeaseQueueItem[], propertyId?: string | null): number {
  return items.filter(
    (item) =>
      item.status !== 'duplicate_blocked' && (!propertyId || importDraftPropertyId(item) === propertyId),
  ).length;
}
