import { normalizePartyName, significantNameTokens } from './aiLease/leaseTextNormalize';

export type SearchableRecord = {
  id: string;
  title: string;
  subtitle?: string;
  keywords?: Array<string | null | undefined>;
};

function haystack(record: SearchableRecord): string {
  return normalizePartyName([record.title, record.subtitle, ...(record.keywords ?? [])].filter(Boolean).join(' '));
}

export function searchRecords<T extends SearchableRecord>(records: T[], query: string, limit = 20): T[] {
  const q = query.trim();
  if (!q) return records.slice(0, limit);
  const qNorm = normalizePartyName(q);
  const qTokens = significantNameTokens(q);
  const qDigits = q.replace(/\D/g, '');

  const scored = records
    .map((record) => {
      const hay = haystack(record);
      let score = 0;
      if (hay === qNorm) score += 100;
      if (hay.includes(qNorm) || qNorm.includes(hay)) score += 40;
      const hits = qTokens.filter((token) => hay.includes(token)).length;
      if (hits > 0) score += hits * 15;
      if (qDigits.length >= 3 && hay.replace(/\D/g, '').includes(qDigits)) score += 50;
      return { record, score };
    })
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score || a.record.title.localeCompare(b.record.title, 'he'));

  return scored.slice(0, limit).map((row) => row.record);
}
