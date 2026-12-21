import { resolveTenantDisplayName } from './entityNormalize';
import { inferTenantEntityKind } from './tenantHintPresentation';
import type { AiLeaseExtraction, AiLeaseTenantHint } from './types';

export type KeyFact = {
  key: string;
  labelHe: string;
  value: string | null;
  /** `written` = stated in the contract; `computed` = derived by the system. */
  origin: 'written' | 'computed' | 'missing';
  noteHe?: string;
  sourcePage?: number;
};

function dateHe(iso: string | null | undefined): string | null {
  const m = iso?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : iso?.trim() || null;
}

function money(n: number | null | undefined): string | null {
  return typeof n === 'number' && Number.isFinite(n) ? `₪${n.toLocaleString('he-IL')}` : null;
}

export function buildKeyFacts(extraction: AiLeaseExtraction): KeyFact[] {
  const f = extraction.fields;
  const fact = (
    key: string,
    labelHe: string,
    field: { value?: unknown; value_kind?: string; source_page?: number } | undefined,
    format: (v: unknown) => string | null,
    noteHe?: string,
  ): KeyFact => {
    const value = field?.value == null ? null : format(field.value);
    const computed = field?.value_kind === 'inferred';
    return {
      key,
      labelHe,
      value,
      origin: !value ? 'missing' : computed ? 'computed' : 'written',
      noteHe: value && computed ? noteHe : undefined,
      sourcePage: value && !computed ? field?.source_page : undefined,
    };
  };
  return [
    fact('net_area_sqm', 'שטח', f.net_area_sqm, (v) => `${v} מ״ר`),
    fact('rent_per_sqm', 'מחיר למ״ר', f.rent_per_sqm, (v) => money(v as number)),
    fact(
      'monthly_rent',
      'דמי שכירות חודשיים',
      f.monthly_rent,
      (v) => money(v as number),
      'חושב משטח × מחיר למ״ר. ייתכן שאינו הסכום הסופי (שטחים משותפים, מדרגות מחיר, הצמדה ותוספות).',
    ),
    fact('vat_display', 'מע״מ', f.vat_display, (v) => String(v)),
    fact('start_date', 'תחילת החוזה', f.start_date, (v) => dateHe(v as string)),
    fact('end_date', 'סיום החוזה', f.end_date, (v) => dateHe(v as string)),
  ];
}

export type TenantIdentity = {
  legalName: string | null;
  kind: 'company' | 'individual' | 'unknown';
  registrationLabel: 'ח.פ.' | 'ת.ז.' | null;
  registrationNumber: string | null;
  contactName: string | null;
  signatoryName: string | null;
  systemRecordNoteHe: string | null;
};

const norm = (s: string | null | undefined) =>
  (s ?? '').replace(/בע["״]?מ|ltd\.?/gi, '').replace(/[^\p{L}\p{N}]+/gu, '').toLowerCase();

/**
 * The legal party comes from the contract; a contact or signatory is never presented as the tenant.
 * When the chosen system record is named after a person but the contract is with a company, say so.
 */
export function buildTenantIdentity(hint: AiLeaseTenantHint, systemTenantLabel?: string | null): TenantIdentity {
  const resolved = resolveTenantDisplayName({
    blockName: hint.display_name,
    companyName: hint.company_name,
    regexName: hint.display_name,
    signatoryName: hint.signatory_name ?? hint.contact_name,
  });
  const legalName = resolved.display_name !== 'לא זוהה שם שוכר' ? resolved.display_name : null;
  const kind = inferTenantEntityKind({ ...hint, display_name: resolved.display_name, company_name: resolved.company_name });
  const contactName = hint.contact_name?.trim() || null;
  const signatoryName = hint.signatory_name?.trim() || null;

  let systemRecordNoteHe: string | null = null;
  const system = systemTenantLabel?.trim();
  if (system && legalName && norm(system) !== norm(legalName)) {
    const isContact = [contactName, signatoryName].some((p) => p && norm(p) === norm(system));
    systemRecordNoteHe =
      kind === 'company' && isContact
        ? `הרשומה במערכת «${system}» היא איש הקשר בחוזה, לא החברה השוכרת. הרשומה לא תשתנה אוטומטית.`
        : `שם הרשומה במערכת «${system}» שונה מהשוכר בחוזה. ודאו שמדובר באותו שוכר.`;
  }

  return {
    legalName,
    kind,
    registrationLabel: kind === 'company' ? 'ח.פ.' : kind === 'individual' ? 'ת.ז.' : null,
    registrationNumber: (kind === 'company' ? hint.company_number : hint.id_number)?.trim() || null,
    contactName: contactName && norm(contactName) !== norm(legalName) ? contactName : null,
    signatoryName: signatoryName && norm(signatoryName) !== norm(legalName) ? signatoryName : null,
    systemRecordNoteHe,
  };
}
