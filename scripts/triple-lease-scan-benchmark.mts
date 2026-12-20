/**
 * Local benchmark: 3 full OCR runs on the same PDF. No file content printed.
 * Usage: $env:LOCAL_COMMERCIAL_PDF='C:\path\to\lease.pdf'; npx vite-node scripts/triple-lease-scan-benchmark.mts
 */
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { extractLeaseDocumentLocally } from '../src/lib/aiLease/extractLeaseDocument';
import { runLeaseDocumentIntelligence } from '../src/lib/aiLease/documentIntelligence';
import { extractionRichnessScore } from '../src/lib/aiLease/extractionRichness';
import { LEASE_OCR_ENGINE_VERSION } from '../src/lib/aiLease/ocrSessionCache';
import { LEASE_EXTRACTION_PIPELINE_VERSION } from '../src/lib/aiLease/extractionPipelineVersion';

const path = process.env.LOCAL_COMMERCIAL_PDF;
if (!path) {
  console.error('Set LOCAL_COMMERCIAL_PDF to a local PDF path.');
  process.exit(1);
}

async function sha256File(filePath: string): Promise<string> {
  const buf = await readFile(filePath);
  return createHash('sha256').update(buf).digest('hex');
}

async function runOnce(file: File, run: number) {
  const t0 = Date.now();
  const local = await extractLeaseDocumentLocally(file, { contentHash: await sha256File(path!) });
  const intel = runLeaseDocumentIntelligence({
    fileName: file.name,
    text: local.text,
    pageCount: local.pageCount,
  });
  return {
    run,
    totalMs: Date.now() - t0,
    timingsMs: local.timingsMs ?? {},
    textLen: local.text.length,
    richness: extractionRichnessScore(intel.extraction),
    method: local.method,
  };
}

const buf = await readFile(path);
const hash = createHash('sha256').update(buf).digest('hex');
const file = new File([buf], 'benchmark.pdf', { type: 'application/pdf' });

console.log(
  JSON.stringify(
    {
      checksumSha256: hash,
      ocrEngineVersion: LEASE_OCR_ENGINE_VERSION,
      pipelineVersion: LEASE_EXTRACTION_PIPELINE_VERSION,
      runs: [await runOnce(file, 1), await runOnce(file, 2), await runOnce(file, 3)],
    },
    null,
    2,
  ),
);