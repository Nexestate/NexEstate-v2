import { measureLeaseTextSignals, type LeaseTextSignals } from './documentTextSignals';
import { runLeaseDocumentIntelligence } from './documentIntelligence';
import { extractionRichnessScore } from './extractionRichness';
import type { AiLeaseExtractionFields } from './types';

export type FieldDiagnosticRow = {
  key: string;
  inRawText: boolean;
  inExtraction: boolean;
  extractedValue?: string;
  sourcePage?: number;
};

const PROBE_PATTERNS: Array<{ key: string; re: RegExp }> = [
  { key: 'company_hp', re: /(?:ח\.?\s*[פףם]\.?|ח\.ם\.?)\s*[:：]?\s*(\d{8,9})/i },
  { key: 'net_area_sqm', re: /שטח\s*נטו[^\d]{0,12}([\d.]+)/i },
  { key: 'rent_per_sqm', re: /([\d.,]+)\s*₪?\s*למ["״']?ר/i },
  { key: 'cadastral_gush', re: /גוש\s*[:：]?\s*(\d{4,6})/i },
  { key: 'vat_added', re: /(?:בתוספת|יצורף)\s*מע["״'׳]?מ/i },
  { key: 'start_date', re: /(\d{1,2}[./]\d{1,2}[./]\d{4})/ },
];

function fieldHasValue(fields: AiLeaseExtractionFields, key: keyof AiLeaseExtractionFields): boolean {
  const node = fields[key];
  if (!node || typeof node !== 'object' || !('value' in node)) return false;
  const v = node.value;
  return v != null && v !== '';
}

export type ExtractionDiagnosticReport = {
  signals: LeaseTextSignals;
  richness: number;
  qualityStatus: string;
  failureLayer: string | null;
  rows: FieldDiagnosticRow[];
  likelyBottleneck: 'ocr' | 'parser' | 'validation' | 'display' | 'unknown';
};

export function runExtractionDiagnostic(input: {
  fileName: string;
  text: string;
  pageCount: number;
}): ExtractionDiagnosticReport {
  const signals = measureLeaseTextSignals(input.text);
  const intel = runLeaseDocumentIntelligence({
    fileName: input.fileName,
    text: input.text,
    pageCount: input.pageCount,
  });
  const f = intel.extraction.fields;
  const rows: FieldDiagnosticRow[] = PROBE_PATTERNS.map((probe) => {
    const inRaw = probe.re.test(input.text);
    let inExtraction = false;
    let extractedValue: string | undefined;
    let sourcePage: number | undefined;
    if (probe.key === 'company_hp') {
      inExtraction = Boolean(intel.extraction.tenant_hint.company_number);
      extractedValue = intel.extraction.tenant_hint.company_number;
    } else if (probe.key === 'vat_added') {
      inExtraction =
        f.include_vat?.value === false ||
        /בתוספת|מע"מ|מע״מ/i.test(String(f.vat_display?.value ?? ''));
      extractedValue = f.vat_display?.value ?? (f.include_vat != null ? String(f.include_vat.value) : undefined);
    } else if (probe.key === 'start_date') {
      inExtraction = Boolean(f.start_date?.value);
      extractedValue = f.start_date?.value ?? undefined;
      sourcePage = f.start_date?.source_page;
    } else {
      const mapKey = probe.key as keyof AiLeaseExtractionFields;
      inExtraction = fieldHasValue(f, mapKey);
      const node = f[mapKey];
      if (node && typeof node === 'object' && 'value' in node) {
        extractedValue = String(node.value);
        sourcePage = node.source_page;
      }
    }
    return { key: probe.key, inRawText: inRaw, inExtraction, extractedValue, sourcePage };
  });

  const gaps = rows.filter((r) => r.inRawText && !r.inExtraction).length;
  let likelyBottleneck: ExtractionDiagnosticReport['likelyBottleneck'] = 'unknown';
  if (signals.signalScore < 4) likelyBottleneck = 'ocr';
  else if (gaps >= 2) likelyBottleneck = 'parser';
  else if (intel.quality.status === 'insufficient' && gaps === 0) likelyBottleneck = 'validation';
  else likelyBottleneck = 'display';

  return {
    signals,
    richness: extractionRichnessScore(intel.extraction),
    qualityStatus: intel.quality.status,
    failureLayer: intel.quality.failureLayer,
    rows,
    likelyBottleneck,
  };
}