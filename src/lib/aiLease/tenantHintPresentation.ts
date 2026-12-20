import type { AiLeaseTenantHint } from './types';
import { companyIdReviewHint } from './israeliCompanyId';

export type TenantEntityKind = 'company' | 'individual' | 'unknown';

export function inferTenantEntityKind(hint: AiLeaseTenantHint): TenantEntityKind {
  if (hint.company_number || hint.company_name || /בע"מ|בעמ|ltd/i.test(hint.display_name ?? '')) return 'company';
  if (hint.id_number) return 'individual';
  return 'unknown';
}

export function tenantHintRowsForForm(hint: AiLeaseTenantHint): Array<{ key: string; label: string; value: string }> {
  const kind = inferTenantEntityKind(hint);
  const rows: Array<{ key: string; label: string; value: string }> = [
    { key: 'entity_kind', label: 'סוג שוכר', value: kind === 'company' ? 'חברה' : kind === 'individual' ? 'אדם פרטי' : 'לא זוהה' },
    { key: 'display_name', label: kind === 'company' ? 'שם החברה (שוכר)' : 'שם השוכר', value: hint.display_name },
  ];
  if (kind === 'company' && hint.company_name && normalize(hint.company_name) !== normalize(hint.display_name)) {
    rows.push({ key: 'company_name', label: 'שם חברה נוסף במסמך', value: hint.company_name });
  }
  if (kind === 'company') {
    rows.push({ key: 'company_number', label: 'מספר ח.פ.', value: hint.company_number ?? '' });
  } else {
    rows.push({ key: 'id_number', label: 'תעודת זהות', value: hint.id_number ?? hint.fake_id_number ?? '' });
  }
  return rows;
}

function normalize(v: string) {
  return v.replace(/\s+/g, ' ').trim().toLowerCase();
}

export function tenantCompanyNumberWarning(hint: AiLeaseTenantHint): string | null {
  if (inferTenantEntityKind(hint) !== 'company') return null;
  return companyIdReviewHint(hint.company_number);
}