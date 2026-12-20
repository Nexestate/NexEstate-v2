/**
 * Layer-by-layer extraction diagnostic on local text file or env path (no Git, no upload).
 *
 *   $env:LEASE_DIAG_TEXT = 'C:\temp\lease-ocr.txt'
 *   npx vite-node scripts/lease-extraction-diagnostic.mts
 */
import { readFileSync } from 'node:fs';
import { runExtractionDiagnostic } from '../src/lib/aiLease/extractionDiagnostic.ts';

const path = process.env.LEASE_DIAG_TEXT ?? process.env.LOCAL_LEASE_TEXT;
if (!path) {
  console.error('Set LEASE_DIAG_TEXT to a UTF-8 text file path.');
  process.exit(1);
}

const text = readFileSync(path, 'utf8');
const report = runExtractionDiagnostic({
  fileName: 'local.txt',
  text,
  pageCount: Math.max(1, [...text.matchAll(/--- עמוד (\d+) ---/g)].length),
});

console.log(JSON.stringify(report, null, 2));