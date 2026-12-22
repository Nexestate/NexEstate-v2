import { CRITICAL_LEASE_FIELDS } from './schema';

export type ExpectedField = {
  key: string;
  value: string | number | boolean | null;
  presentInDocument: boolean;
  critical?: boolean;
};

export type ActualField = {
  key: string;
  value: string | number | boolean | null | undefined;
};

export type ExtractionEvaluation = {
  scored: number;
  correct: number;
  accuracy: number;
  criticalScored: number;
  criticalCorrect: number;
  criticalAccuracy: number;
  wrongValues: string[];
  invented: string[];
  missing: string[];
};

function normalize(value: string | number | boolean | null | undefined): string {
  if (value == null) return '';
  return String(value).trim().toLowerCase();
}

export function evaluateExtraction(expected: ExpectedField[], actual: ActualField[]): ExtractionEvaluation {
  const actualByKey = new Map(actual.map((row) => [row.key, row.value]));
  const expectedKeys = new Set(expected.map((row) => row.key));
  let scored = 0;
  let correct = 0;
  let criticalScored = 0;
  let criticalCorrect = 0;
  const wrongValues: string[] = [];
  const missing: string[] = [];
  const invented: string[] = [];

  for (const row of expected) {
    const got = actualByKey.get(row.key);
    const critical = row.critical ?? (CRITICAL_LEASE_FIELDS as readonly string[]).includes(row.key);
    if (!row.presentInDocument) {
      if (got != null && normalize(got) !== '') invented.push(row.key);
      continue;
    }
    scored += 1;
    if (critical) criticalScored += 1;
    if (got == null || normalize(got) === '') {
      missing.push(row.key);
      continue;
    }
    if (normalize(got) === normalize(row.value)) {
      correct += 1;
      if (critical) criticalCorrect += 1;
    } else {
      wrongValues.push(row.key);
    }
  }

  for (const row of actual) {
    if (!expectedKeys.has(row.key) && row.value != null && normalize(row.value) !== '') {
      invented.push(row.key);
    }
  }

  return {
    scored,
    correct,
    accuracy: scored === 0 ? 0 : correct / scored,
    criticalScored,
    criticalCorrect,
    criticalAccuracy: criticalScored === 0 ? 0 : criticalCorrect / criticalScored,
    wrongValues,
    invented,
    missing,
  };
}

export function criticalValueMayAutoApprove(evaluation: ExtractionEvaluation): boolean {
  return evaluation.criticalAccuracy === 1 && evaluation.wrongValues.every((key) => !(CRITICAL_LEASE_FIELDS as readonly string[]).includes(key));
}
