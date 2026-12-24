import type { LeaseImportOperationKind } from './leaseImportOperationKind';

export type ApplyPlanInput = {
  operationKind: LeaseImportOperationKind;
  tenant: { create: boolean; label?: string | null; approvedContactFields: string[] };
  unit: { create: boolean; label?: string | null };
  propertyLabel?: string | null;
  existingLeaseLabel?: string | null;
  previousLeaseLabel?: string | null;
  approvedLeaseChanges: number;
  documentSaved: boolean;
  propertyId?: string | null;
  unitId?: string | null;
  tenantId?: string | null;
  leaseId?: string | null;
};

export type ApplyPlan = {
  buttonHe: string;
  stepsHe: string[];
  untouchedHe: string[];
  /** Stable fingerprint of what will be written, used to avoid saving the same draft twice. */
  signature: string;
};

const BUTTON_HE: Record<LeaseImportOperationKind, string> = {
  new_lease: 'שמירת טיוטת חוזה חדש',
  attach_original_agreement: 'שמירת טיוטת צירוף ההסכם',
  enrich_existing: 'שמירת טיוטת השלמה לחוזה',
  import_annex: 'שמירת טיוטת הנספח',
  lease_extension: 'שמירת טיוטת הארכת החוזה',
  terms_change: 'שמירת טיוטת שינוי התנאים',
  tenant_replacement: 'שמירת טיוטת החלפת שוכר',
  future_lease: 'שמירת טיוטת חוזה עתידי',
  replace_lease: 'שמירת טיוטת החלפת חוזה',
  agreed_end: 'שמירת טיוטת סיום מוסכם',
};

export function buildApplyPlan(input: ApplyPlanInput): ApplyPlan {
  const steps: string[] = [];
  const untouched: string[] = [];

  if (input.tenant.create) steps.push(`כרטיס שוכר חדש: ${input.tenant.label ?? 'לפי החוזה'}`);
  else if (input.tenant.approvedContactFields.length > 0)
    steps.push(`עדכון ${input.tenant.approvedContactFields.length} פרטי קשר שאישרת עבור ${input.tenant.label ?? 'השוכר'}`);
  else if (input.tenant.label) untouched.push(`רשומת השוכר ${input.tenant.label}`);

  if (input.unit.create) steps.push(`יחידה חדשה: ${input.unit.label ?? 'לפי החוזה'}`);
  else if (input.unit.label) untouched.push(`היחידה ${input.unit.label}`);

  if (input.operationKind === 'tenant_replacement' || input.operationKind === 'replace_lease') {
    steps.push(
      `החלפת שוכר${input.unit.label ? ` ביחידה ${input.unit.label}` : ''}${input.propertyLabel ? ` בנכס ${input.propertyLabel}` : ''}`,
    );
    steps.push(`חוזה חדש${input.tenant.label ? ` עבור ${input.tenant.label}` : ''}`);
    if (input.previousLeaseLabel) steps.push(`סיום החוזה הקודם ${input.previousLeaseLabel} במועד המוסכם`);
    else steps.push('סיום החוזה הקודם במועד המוסכם');
    untouched.push('רשומת השוכר והחוזה הקודמים נשמרות בהיסטוריה');
  } else if (input.operationKind === 'agreed_end') {
    steps.push(`סיום מוסכם${input.existingLeaseLabel ? ` של ${input.existingLeaseLabel}` : ''}`);
    untouched.push('השוכר, המסמכים וההיסטוריה נשמרים');
  } else if (input.operationKind === 'future_lease') {
    steps.push(
      `תזמון חוזה עתידי${input.unit.label ? ` ביחידה ${input.unit.label}` : ''}${input.propertyLabel ? ` בנכס ${input.propertyLabel}` : ''}`,
    );
    untouched.push('השוכר הנוכחי עד מועד התחולה המאושר');
    if (input.previousLeaseLabel) untouched.push(`החוזה הקודם ${input.previousLeaseLabel} עד מועד התחולה`);
  } else if (input.existingLeaseLabel) {
    if (input.approvedLeaseChanges > 0)
      steps.push(`${input.approvedLeaseChanges} שינויים שאישרת בחוזה ${input.existingLeaseLabel}`);
    else untouched.push(`החוזה ${input.existingLeaseLabel}`);
  } else {
    steps.push(`חוזה חדש${input.propertyLabel ? ` בנכס ${input.propertyLabel}` : ''}`);
  }

  untouched.push('תשלומים, חיובים והיסטוריה כספית');
  if (!input.documentSaved) untouched.push('המסמך המקורי לא נשמר בשרת');

  return {
    buttonHe: BUTTON_HE[input.operationKind],
    stepsHe: steps,
    untouchedHe: untouched,
    signature: JSON.stringify([
      input.operationKind,
      input.propertyId ?? null,
      input.unitId ?? null,
      input.tenantId ?? null,
      input.leaseId ?? null,
      input.tenant.create,
      [...input.tenant.approvedContactFields].sort(),
      input.unit.create,
      input.existingLeaseLabel ?? null,
      input.previousLeaseLabel ?? null,
      input.approvedLeaseChanges,
    ]),
  };
}
