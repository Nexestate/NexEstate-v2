import { join } from 'node:path';

/**
 * Tracked visual evidence under docs/screenshots is rewritten only with CAPTURE_EVIDENCE=1.
 * Routine localDB runs must leave CAPTURE_EVIDENCE unset so audit output stays under
 * test-results/evidence/ and does not fight Windows locks on committed PNGs.
 */
export const EVIDENCE_ROOT = process.env.CAPTURE_EVIDENCE === '1' ? join('docs', 'screenshots') : join('test-results', 'evidence');

export function evidencePath(...parts: string[]): string {
  return join(EVIDENCE_ROOT, ...parts);
}
