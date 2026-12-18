import office from '../../../fixtures/ai-lease/synthetic/synthetic-lease-office-tlv-001.extracted.json';
import retail from '../../../fixtures/ai-lease/synthetic/synthetic-lease-retail-002.extracted.json';
import warehouse from '../../../fixtures/ai-lease/synthetic/synthetic-lease-warehouse-003.extracted.json';
import type { AiLeaseExtraction } from './types';
import { validateAiLeaseExtraction } from './validateExtraction';

const RAW_FIXTURES: Record<string, unknown> = {
  'synthetic-lease-office-tlv-001': office,
  'synthetic-lease-retail-002': retail,
  'synthetic-lease-warehouse-003': warehouse,
};

export const SYNTHETIC_AI_LEASE_FIXTURE_IDS = Object.freeze(
  Object.keys(RAW_FIXTURES),
) as readonly string[];

export function listSyntheticFixtureIds(): readonly string[] {
  return SYNTHETIC_AI_LEASE_FIXTURE_IDS;
}

export function syntheticFixtureLabelHe(fixtureId: string): string {
  switch (fixtureId) {
    case 'synthetic-lease-office-tlv-001':
      return 'חוזה משרדים לדוגמה — תל אביב';
    case 'synthetic-lease-retail-002':
      return 'חוזה מסחרי לדוגמה — חיפה';
    case 'synthetic-lease-warehouse-003':
      return 'חוזה מחסן לדוגמה — דרום';
    default:
      return 'מסמך דוגמה';
  }
}

export function loadSyntheticFixture(fixtureId: string): AiLeaseExtraction {
  const raw = RAW_FIXTURES[fixtureId];
  if (!raw) {
    throw new Error(`Unknown synthetic AI lease fixture: ${fixtureId}`);
  }
  const validated = validateAiLeaseExtraction(raw);
  if (!validated.ok) {
    const detail = validated.issues.map((i) => `${i.path}: ${i.message}`).join('; ');
    throw new Error(`Invalid fixture ${fixtureId}: ${detail}`);
  }
  return validated.data;
}

/** Parse JSON from an upload or test harness without touching production data. */
export function parseAiLeaseExtractionJson(json: unknown): AiLeaseExtraction {
  const validated = validateAiLeaseExtraction(json);
  if (!validated.ok) {
    const detail = validated.issues.map((i) => `${i.path}: ${i.message}`).join('; ');
    throw new Error(`Invalid AI lease extraction JSON: ${detail}`);
  }
  return validated.data;
}