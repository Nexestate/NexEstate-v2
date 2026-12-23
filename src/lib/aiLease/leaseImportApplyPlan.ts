import type { LeaseImportOperationKind } from './leaseImportOperationKind';

export type ApplyPlanInput = {
  operationKind: LeaseImportOperationKind;
  tenant: { create: boolean; label?: string | null; approvedContactFields: string[] };
  unit: { create: boolean; label?: string | null };
  propertyLabel?: string | null;
  existingLeaseLabel?: string | null;
  approvedLeaseChanges: number;
  documentSaved: boolean;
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

  if (input.existingLeaseLabel) {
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
      input.tenant.create,
      [...input.tenant.approvedContactFields].sort(),
      input.unit.create,
      input.existingLeaseLabel ?? null,
      input.approvedLeaseChanges,
    ]),
  };
}
