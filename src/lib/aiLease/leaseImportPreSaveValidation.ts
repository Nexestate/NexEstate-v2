import type { LeaseImportAgreementAudit } from './leaseImportAgreementAudit';
import type { ReviewGate } from './leaseImportReviewGate';

export type LeaseImportPreSaveValidationInput = {
  audit: LeaseImportAgreementAudit | null;
  reviewGate: ReviewGate | null;
  propertyId: string | null;
  unitId: string | null;
  tenantId: string | null;
  monthlyRent: number | null;
  startDate: string | null;
  operationRequiresPreviousLease: boolean;
  previousLeaseId: string | null;
  agreedEndApproved: boolean;
};

export type LeaseImportPreSaveValidation = {
  ok: boolean;
  reasonHe: string | null;
  checks: Array<{ id: string; ok: boolean; detailHe: string }>;
};

/** Client-side mirror of server gate expectations before calling apply_lease_import_atomic. */
export function validateLeaseImportBeforePersist(input: LeaseImportPreSaveValidationInput): LeaseImportPreSaveValidation {
  const checks: LeaseImportPreSaveValidation['checks'] = [];

  const push = (id: string, ok: boolean, detailHe: string) => checks.push({ id, ok, detailHe });

  push('property', Boolean(input.propertyId), 'נכס נדרש לשמירה');
  push('unit', Boolean(input.unitId), 'יחידה נדרשת לשמירה');
  push('tenant', Boolean(input.tenantId), 'שוכר נדרש לשמירה');
  push('start', Boolean(input.startDate), 'תחילת שכירות נדרשת');
  push('rent', input.monthlyRent != null && input.monthlyRent >= 0, 'דמי שכירות חוקיים נדרשים');

  if (input.reviewGate) {
    push('review_gate', input.reviewGate.canContinue, input.reviewGate.blockReasonHe ?? 'יש להשלים אישורי שדות');
  }

  if (input.audit?.hasBlockingMaterial) {
    push(
      'material_audit',
      false,
      `נותרו ${input.audit.unresolvedMaterialCount} החלטות מהותיות ללא אישור`,
    );
  } else {
    push('material_audit', true, 'אין סתירות מהותיות פתוחות');
  }

  if (input.operationRequiresPreviousLease) {
    push(
      'previous_lease',
      Boolean(input.previousLeaseId) && input.agreedEndApproved,
      'החלפת שוכר דורשת חוזה קודם ואישור סיום מוסכם',
    );
  }

  const failed = checks.find((c) => !c.ok);
  return { ok: !failed, reasonHe: failed?.detailHe ?? null, checks };
}