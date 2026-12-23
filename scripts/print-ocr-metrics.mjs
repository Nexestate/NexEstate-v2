#!/usr/bin/env node
/** Print OCR/extraction metrics only. Never prints field values. */
import { readFileSync } from 'node:fs';

const path = process.argv[2];
if (!path) {
  console.error('Usage: node scripts/print-ocr-metrics.mjs <report.json>');
  process.exit(1);
}
const report = JSON.parse(readFileSync(path, 'utf8'));
const fields = report.fields ?? {};
const keys = Object.keys(fields);
const present = keys.filter((key) => {
  const value = fields[key];
  return value != null && String(value).trim() !== '' && value !== 'לא זוהה שם שוכר';
});
const critical = [
  'landlord_name',
  'start_date',
  'end_date',
  'monthly_rent',
  'unit_number',
  'net_area_sqm',
  'include_vat',
  'indexation',
  'guarantee_amount',
  'insurance_notes',
  'renewal_options',
];
console.log(
  JSON.stringify(
    {
      method: report.method ?? null,
      pageCount: report.pageCount ?? null,
      textLen: report.textLen ?? report.documentTextLen ?? null,
      elapsedMs: report.elapsedMs ?? null,
      qualityStatus: report.qualityStatus ?? null,
      fieldCount: keys.length,
      presentCount: present.length,
      criticalPresent: critical.filter((key) => present.includes(key)),
      criticalMissing: critical.filter((key) => !present.includes(key)),
      tenantHintPresent: Boolean(report.tenant_hint?.display_name),
      companyPresent: Boolean(report.tenant_hint?.company_number),
      idPresent: Boolean(report.tenant_hint?.id_number),
    },
    null,
    2,
  ),
);
