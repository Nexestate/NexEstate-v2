import { join } from 'node:path';

/**
 * Tracked visual evidence under docs/screenshots is rewritten only with CAPTURE_EVIDENCE=1.
 * Routine runs write to the git-ignored test-results/evidence tree instead.
 */
export const EVIDENCE_ROOT = process.env.CAPTURE_EVIDENCE === '1' ? join('docs', 'screenshots') : join('test-results', 'evidence');

export function evidencePath(...parts: string[]): string {
  return join(EVIDENCE_ROOT, ...parts);
}
