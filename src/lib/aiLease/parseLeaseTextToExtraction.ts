import type { AiLeaseExtraction, AiLeaseExtractionFields } from './types';

function detectLanguage(text: string): 'he' | 'en' | 'he-en' {
  const he = /[\u0590-\u05FF]/.test(text);
  const en = /[A-Za-z]/.test(text);
  if (he && en) return 'he-en';
  if (he) return 'he';
  return 'en';
}

function snippet(text: string, index: number, length = 80): string {
  const start = Math.max(0, index - 20);
  return text.slice(start, start + length).replace(/\s+/g, ' ').trim();
}

function parseAmount(raw: string): number | null {
  const normalized = raw.replace(/[,\s]/g, '').replace(/[^\d.]/g, '');
  if (!normalized) return null;
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}

function toIsoDate(raw: string): string | null {
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) return raw;
  const dmy = raw.match(/^(\d{1,2})[./](\d{1,2})[./](\d{2,4})$/);
  if (!dmy) return null;
  const day = dmy[1]!.padStart(2, '0');
  const month = dmy[2]!.padStart(2, '0');
  let year = dmy[3]!;
  if (year.length === 2) year = `20${year}`;
  return `${year}-${month}-${day}`;
}

function firstMatch(text: string, patterns: RegExp[]): { value: string; index: number } | null {
  for (const re of patterns) {
    const flags = re.flags.includes('g') ? re.flags : `${re.flags}g`;
    const global = new RegExp(re.source, flags);
    let match: RegExpExecArray | null;
    while ((match = global.exec(text))) {
      if (match[1]?.trim()) return { value: match[1].trim(), index: match.index };
    }
  }
  return null;
}

function moneyField(text: string, patterns: RegExp[]) {
  const hit = firstMatch(text, patterns);
  if (!hit) {
    return { value: null, currency: 'ILS' as const, source_page: 1, confidence: 0.15 };
  }
  const amount = parseAmount(hit.value);
  return {
    value: amount,
    currency: 'ILS' as const,
    source_page: 1,
    confidence: amount == null ? 0.25 : 0.62,
    source_snippet: snippet(text, hit.index),
  };
}

function dateField(text: string, patterns: RegExp[]) {
  const hit = firstMatch(text, patterns);
  if (!hit) {
    return { value: null, source_page: 1, confidence: 0.15 };
  }
  const iso = toIsoDate(hit.value);
  return {
    value: iso,
    source_page: 1,
    confidence: iso ? 0.64 : 0.28,
    source_snippet: snippet(text, hit.index),
  };
}

function textField(text: string, patterns: RegExp[]) {
  const hit = firstMatch(text, patterns);
  if (!hit) {
    return { value: null, source_page: 1, confidence: 0.15 };
  }
  return {
    value: hit.value,
    source_page: 1,
    confidence: hit.value.length > 1 ? 0.58 : 0.3,
    source_snippet: snippet(text, hit.index),
  };
}

export function parseLeaseTextToExtraction(input: {
  fileName: string;
  text: string;
  pageCount: number;
}): AiLeaseExtraction {
  const text = input.text.replace(/\r/g, '');
  const tenantHit = firstMatch(text, [
    /(?:שם\s*השוכר|השוכר|Tenant(?:\s*name)?)\s*[:：\-]\s*([^\n]{2,80})/i,
    /בין\s+([^\n,]{2,60})\s+לבין/i,
  ]);

  const fields: AiLeaseExtractionFields = {
    start_date: dateField(text, [
      /(?:תחילת(?:\s*ה?שכירות|\s*החוזה)?|start\s*date|commencement)\s*[:：\-]?\s*(\d{1,2}[./]\d{1,2}[./]\d{2,4}|\d{4}-\d{2}-\d{2})/i,
    ]),
    end_date: dateField(text, [
      /(?:סיום(?:\s*ה?שכירות|\s*החוזה)?|end\s*date|expiry)\s*[:：\-]?\s*(\d{1,2}[./]\d{1,2}[./]\d{2,4}|\d{4}-\d{2}-\d{2})/i,
    ]),
    monthly_rent: moneyField(text, [
      /(?:דמי\s*שכירות|שכירות\s*חודשית|שכ["״']ד|monthly\s*rent)\s*[:：\-]?\s*₪?\s*([\d,.]+)/i,
    ]),
    deposit: moneyField(text, [
      /(?:פיקדון|ערבות|deposit)\s*[:：\-]?\s*₪?\s*([\d,.\s]+)/i,
    ]),
    notice_period_days: (() => {
      const hit = firstMatch(text, [/(?:הודעה\s*מוקדמת|notice(?:\s*period)?)\s*[:：\-]?\s*(\d{1,3})/i]);
      if (!hit) return { value: null, source_page: 1, confidence: 0.15 };
      const days = Number(hit.value);
      return {
        value: Number.isFinite(days) ? days : null,
        source_page: 1,
        confidence: Number.isFinite(days) ? 0.55 : 0.25,
        source_snippet: snippet(text, hit.index),
      };
    })(),
    special_terms: textField(text, [/(?:תנאים\s*מיוחדים|special\s*terms)\s*[:：\-]\s*([^\n]{3,200})/i]),
  };

  const titleBase = input.fileName.replace(/\.[^.]+$/, '') || 'חוזה שהועלה';

  return {
    fixture_id: `local-${Date.now().toString(36)}`,
    synthetic: false,
    document_meta: {
      title: titleBase.slice(0, 120),
      language: detectLanguage(text),
      page_count: Math.max(1, input.pageCount),
      stand_in_file: '',
    },
    tenant_hint: {
      display_name: tenantHit?.value.slice(0, 80) || 'לא זוהה שם שוכר',
    },
    fields,
  };
}
