export type TenantIdentityStub = {
  id: string;
  full_name: string;
  id_number?: string | null;
  phone?: string | null;
};

export type ExtractedTenantHintStub = {
  display_name: string;
  fake_id_number?: string;
  fake_phone?: string;
};

export type DuplicateTenantDetectionResult = {
  /** Pilot stub — always requires manual review before linking. */
  requiresManualReview: true;
  possibleDuplicateTenantIds: string[];
  matchedOn: Array<'id_number' | 'phone' | 'name'>;
};

function normalizePhone(phone: string | null | undefined): string {
  return (phone ?? '').replace(/\D/g, '');
}

function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Stub helper for WP-AI-LEASE pilot — flags potential duplicates, does not merge or create tenants.
 */
export function detectPossibleDuplicateTenants(
  existingTenants: TenantIdentityStub[],
  hint: ExtractedTenantHintStub,
): DuplicateTenantDetectionResult {
  const matchedOn: DuplicateTenantDetectionResult['matchedOn'] = [];
  const ids = new Set<string>();

  const hintId = hint.fake_id_number?.trim();
  const hintPhone = normalizePhone(hint.fake_phone);
  const hintName = normalizeName(hint.display_name);

  for (const tenant of existingTenants) {
    if (hintId && tenant.id_number && hintId === tenant.id_number.trim()) {
      ids.add(tenant.id);
      if (!matchedOn.includes('id_number')) matchedOn.push('id_number');
    }
    const tPhone = normalizePhone(tenant.phone);
    if (hintPhone && tPhone && hintPhone === tPhone) {
      ids.add(tenant.id);
      if (!matchedOn.includes('phone')) matchedOn.push('phone');
    }
    if (hintName && normalizeName(tenant.full_name) === hintName) {
      ids.add(tenant.id);
      if (!matchedOn.includes('name')) matchedOn.push('name');
    }
  }

  return {
    requiresManualReview: true,
    possibleDuplicateTenantIds: [...ids],
    matchedOn,
  };
}