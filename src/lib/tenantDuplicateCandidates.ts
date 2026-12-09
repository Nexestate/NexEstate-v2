import type { Tenant } from '../types/domain';

export type DuplicateMatchReason =
  | 'phone'
  | 'email'
  | 'id_number'
  | 'company_number'
  | 'same_unit';

export type TenantDuplicateCandidate = {
  tenantId: string;
  displayHint: string;
  reasons: DuplicateMatchReason[];
  confidence: 'high' | 'medium';
};

export function normalizePhoneDigits(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('972')) return `0${digits.slice(3)}`;
  return digits;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export type TenantMatchInput = {
  phone?: string;
  email?: string;
  id_number?: string;
  company_number?: string;
  unit_id?: string;
  property_id?: string;
};

function hintName(t: Tenant): string {
  const name = t.full_name?.trim() || 'שוכר';
  return `${name} (${t.id.slice(0, 8)}…)`;
}

/**
 * Advisory duplicate hints for CRM UI — never blocks save.
 * Shared phone/email is valid (family office, guarantor, company line); user confirms before submit.
 */
export function findTenantDuplicateCandidates(
  tenants: Tenant[],
  input: TenantMatchInput,
  excludeId?: string,
): TenantDuplicateCandidate[] {
  const phoneNorm = input.phone ? normalizePhoneDigits(input.phone) : '';
  const emailNorm = input.email ? normalizeEmail(input.email) : '';
  const idNum = input.id_number?.trim();
  const companyNum = input.company_number?.trim();

  const out: TenantDuplicateCandidate[] = [];

  for (const t of tenants) {
    if (excludeId && t.id === excludeId) continue;
    if (t.id.startsWith('__unit__')) continue;

    const reasons: DuplicateMatchReason[] = [];

    if (phoneNorm.length >= 9 && t.phone) {
      const existing = normalizePhoneDigits(t.phone);
      if (existing === phoneNorm) reasons.push('phone');
    }
    if (emailNorm && t.email && normalizeEmail(t.email) === emailNorm) reasons.push('email');
    if (idNum && t.id_number?.trim() === idNum) reasons.push('id_number');
    if (companyNum && t.company_number?.trim() === companyNum) reasons.push('company_number');
    if (input.unit_id && t.unit_id === input.unit_id) reasons.push('same_unit');

    if (reasons.length === 0) continue;

    const confidence: 'high' | 'medium' =
      reasons.some((r) => r === 'phone' || r === 'email' || r === 'id_number' || r === 'company_number') ?
        'high'
      : 'medium';

    out.push({
      tenantId: t.id,
      displayHint: hintName(t),
      reasons,
      confidence,
    });
  }

  return out.sort((a, b) => {
    if (a.confidence === b.confidence) return 0;
    return a.confidence === 'high' ? -1 : 1;
  });
}

export const DUPLICATE_REASON_LABELS: Record<DuplicateMatchReason, string> = {
  phone: 'טלפון זהה',
  email: 'אימייל זהה',
  id_number: 'מזהה זהה',
  company_number: 'ח.פ. זהה',
  same_unit: 'שיוך ליחידה',
};