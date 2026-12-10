/**
 * Managed-property extension stored in `properties.description` (server DB).
 * `legacySchemaStatus` documents the row's `properties.status` — not public marketing intent.
 * Marketing is only via `marketing_listings` or explicit `featured` + for_sale/for_rent.
 */
export type ManagedPropertyMeta = {
  marketingStatus: 'none' | 'planned' | 'paused';
  /** Mirrors properties.status for audit; rented = managed portfolio default (not "הושכר" UI). */
  legacySchemaStatus?: 'rented' | 'for_rent' | 'for_sale' | 'sold';
  managementStatus: 'active' | 'onboarding' | 'setup' | 'inactive' | 'maintenance';
  operationalStatus: 'operating' | 'renovation' | 'marketing_only';
  estimatedValue?: number | null;
  expectedMonthlyRent?: number | null;
  managementFeeMonthly?: number | null;
  vatMode?: 'including' | 'excluding' | 'exempt';
  plannedUnits?: number | null;
  elevators?: number | null;
  sharedAreasSqm?: number | null;
  ownerNote?: string;
  imageUrls?: string[];
  occupancyTargetPercent?: number | null;
  accessNotes?: string;
  /** marketing_standalone = אשף שיווק בלבד, לא בתיק מנוהל */
  portfolioRole?: 'managed' | 'marketing_standalone';
};

const MARKER_START = '\n<!--nexestate:managed:';
const MARKER_END = '-->';

export function embedManagedMeta(description: string, meta: ManagedPropertyMeta): string {
  const clean = stripManagedMeta(description);
  return `${clean}${MARKER_START}${JSON.stringify(meta)}${MARKER_END}`;
}

export function stripManagedMeta(description: string | null | undefined): string {
  if (!description) return '';
  const idx = description.indexOf(MARKER_START);
  return idx >= 0 ? description.slice(0, idx).trimEnd() : description;
}

export function parseManagedMeta(description: string | null | undefined): ManagedPropertyMeta | null {
  if (!description) return null;
  const start = description.indexOf(MARKER_START);
  const end = description.indexOf(MARKER_END, start + MARKER_START.length);
  if (start < 0 || end < 0) return null;
  try {
    return JSON.parse(description.slice(start + MARKER_START.length, end)) as ManagedPropertyMeta;
  } catch {
    return null;
  }
}

/** Prefer `properties.managed_meta` when present; fall back to legacy embed in description. */
const MANAGED_META_KEYS = new Set([
  'marketingStatus',
  'legacySchemaStatus',
  'managementStatus',
  'operationalStatus',
  'estimatedValue',
  'expectedMonthlyRent',
  'managementFeeMonthly',
  'vatMode',
  'plannedUnits',
  'elevators',
  'sharedAreasSqm',
  'ownerNote',
  'imageUrls',
  'occupancyTargetPercent',
  'accessNotes',
  'portfolioRole',
]);

/** Reject unknown keys when writing structured meta (server JSONB). */
export function validateManagedMeta(meta: ManagedPropertyMeta): { ok: true } | { ok: false; reason: string } {
  for (const key of Object.keys(meta)) {
    if (!MANAGED_META_KEYS.has(key)) {
      return { ok: false, reason: `שדה לא מוכר: ${key}` };
    }
  }
  return { ok: true };
}

export function resolveManagedMeta(
  description: string | null | undefined,
  managedMetaColumn?: unknown,
): ManagedPropertyMeta | null {
  if (managedMetaColumn && typeof managedMetaColumn === 'object') {
    const keys = Object.keys(managedMetaColumn as object);
    if (keys.length > 0) return managedMetaColumn as ManagedPropertyMeta;
  }
  return parseManagedMeta(description);
}