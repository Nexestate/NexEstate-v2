export type {
  AiLeaseExtraction,
  AiLeaseExistingLeaseSnapshot,
  AiLeaseFieldDiff,
  AiLeaseReconcileResult,
} from './types';
export {
  loadSyntheticFixture,
  listSyntheticFixtureIds,
  parseAiLeaseExtractionJson,
  SYNTHETIC_AI_LEASE_FIXTURE_IDS,
} from './loadFixture';
export { validateAiLeaseExtraction } from './validateExtraction';
export type { AiLeaseValidationResult, AiLeaseValidationIssue } from './validateExtraction';
export { reconcileDiff, applyApprovedDiffs } from './reconcileDiff';
export {
  detectPossibleDuplicateTenants,
  type TenantIdentityStub,
  type ExtractedTenantHintStub,
  type DuplicateTenantDetectionResult,
} from './duplicateTenantDetection';