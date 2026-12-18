export type TenantIdentityStub = {
  id: string;
  full_name: string;
  id_number?: string | null;
  phone?: string | null;
  email?: string | null;
  company_number?: string | null;
};

export type ExtractedTenantHintStub = {
  display_name: string;
  fake_id_number?: string;
  fake_phone?: string;
  id_number?: string;
  phone?: string;
  email?: string;
  company_number?: string;
};

export type DuplicateTenantDetectionResult = {
  /** Linking always requires manual review. */
  requiresManualReview: true;
  possibleDuplicateTenantIds: string[];
  matchedOn: Array<'id_number' | 'phone' | 'name' | 'email' | 'company_number'>;
};

function normalizePhone(phone: string | null | undefined): string {
  return (phone ?? '').replace(/\D/g, '');
}

function normalizeName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/בע["״'׳]?מ|בעמ|ltd\.?/gi, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function significantTokens(name: string): string[] {
  return normalizeName(name)
    .split(' ')
    .filter((token) => token.length >= 3);
}

function digits(value: string | null | undefined): string {
  return (value ?? '').replace(/\D/g, '');
}

/**
 * Flags potential duplicates. Does not merge or create tenants.
 */
export function detectPossibleDuplicateTenants(
  existingTenants: TenantIdentityStub[],
  hint: ExtractedTenantHintStub,
): DuplicateTenantDetectionResult {
  const matchedOn: DuplicateTenantDetectionResult['matchedOn'] = [];
  const ids = new Set<string>();

  const hintId = digits(hint.id_number || hint.fake_id_number);
  const hintPhone = normalizePhone(hint.phone || hint.fake_phone);
  const hintName = normalizeName(hint.display_name);
  const hintEmail = (hint.email ?? '').trim().toLowerCase();
  const hintHp = digits(hint.company_number);

  for (const tenant of existingTenants) {
    if (hintId && digits(tenant.id_number) === hintId) {
      ids.add(tenant.id);
      if (!matchedOn.includes('id_number')) matchedOn.push('id_number');
    }
    if (hintHp && digits(tenant.company_number) === hintHp) {
      ids.add(tenant.id);
      if (!matchedOn.includes('company_number')) matchedOn.push('company_number');
    }
    const tPhone = normalizePhone(tenant.phone);
    if (hintPhone && tPhone && hintPhone === tPhone) {
      ids.add(tenant.id);
      if (!matchedOn.includes('phone')) matchedOn.push('phone');
    }
    if (hintEmail && (tenant.email ?? '').trim().toLowerCase() === hintEmail) {
      ids.add(tenant.id);
      if (!matchedOn.includes('email')) matchedOn.push('email');
    }
    if (hintName && hintName !== 'לא זוהה שם שוכר' && normalizeName(tenant.full_name) === hintName) {
      ids.add(tenant.id);
      if (!matchedOn.includes('name')) matchedOn.push('name');
    } else if (hintName && hintName !== 'לא זוהה שם שוכר') {
      const overlap = significantTokens(hintName).filter((token) => normalizeName(tenant.full_name).includes(token));
      if (overlap.length > 0) {
        ids.add(tenant.id);
        if (!matchedOn.includes('name')) matchedOn.push('name');
      }
    }
  }

  return {
    requiresManualReview: true,
    possibleDuplicateTenantIds: [...ids],
    matchedOn,
  };
}
