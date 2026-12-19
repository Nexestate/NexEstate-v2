import { readFileSync, writeFileSync } from 'node:fs';
import { parseLeaseTextToExtraction } from '../src/lib/aiLease/parseLeaseTextToExtraction.ts';

const textPath = process.argv[2];
const out = process.argv[3];
if (!textPath) {
  console.error('Usage: vite-node scripts/parse-lease-text-once.mts <text-file> [out-json]');
  process.exit(1);
}
const text = readFileSync(textPath, 'utf8');
const parsed = parseLeaseTextToExtraction({ fileName: 'local.pdf', text, pageCount: 5 });
const payload = JSON.stringify(
  {
    tenant_hint: parsed.tenant_hint,
    fields: Object.fromEntries(
      Object.entries(parsed.fields).map(([k, v]) => [k, (v as { value?: unknown })?.value ?? v]),
    ),
  },
  null,
  2,
);
if (out) writeFileSync(out, payload);
else console.log(payload);