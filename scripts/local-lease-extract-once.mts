import { readFileSync, writeFileSync } from 'node:fs';
import { extractLeaseDocumentLocally } from '../src/lib/aiLease/extractLeaseDocument.ts';
import { runLeaseDocumentIntelligence } from '../src/lib/aiLease/documentIntelligence.ts';

const pdfArg = process.argv[2];
if (!pdfArg) {
  console.error('Usage: vite-node scripts/local-lease-extract-once.mts <pdf-path>');
  process.exit(1);
}
const buf = readFileSync(pdfArg);
const file = new File([buf], 'contract.pdf', { type: 'application/pdf' });
const t0 = Date.now();
const local = await extractLeaseDocumentLocally(file, { enhanced: false });
const { extraction: parsed, quality } = runLeaseDocumentIntelligence({
  fileName: file.name,
  text: local.text,
  pageCount: local.pageCount,
});
const elapsed = Date.now() - t0;
const f = parsed.fields;
const hint = parsed.tenant_hint;
const pick = (x: unknown) =>
  x && typeof x === 'object' && x !== null && 'value' in x ? (x as { value: unknown }).value : x;
const report = {
  elapsedMs: elapsed,
  method: local.method,
  methodHe: local.methodHe,
  textLen: local.text.length,
  pageCount: local.pageCount,
  timingsMs: local.timingsMs,
  tenant_hint: hint,
  fields: Object.fromEntries(Object.entries(f).map(([k, v]) => [k, pick(v)])),
  confidences: Object.fromEntries(
    Object.entries(f).map(([k, v]) => [k, (v as { confidence?: number })?.confidence ?? null]),
  ),
  qualityStatus: quality.status,
  detectedGroups: quality.detectedGroups,
};
const out =
  process.env.LEASE_EXTRACT_REPORT_OUT ??
  'C:\\Users\\User\\AppData\\Local\\Temp\\nexestate-lease-extract-report.json';
writeFileSync(out, JSON.stringify(report, null, 2));
console.log('WROTE', out);
console.log('method', local.method, 'pages', local.pageCount, 'textLen', local.text.length, 'ms', elapsed);