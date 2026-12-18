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

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a) return b.length;
  if (!b) return a.length;
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    let prev = i - 1;
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const temp = row[j]!;
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min((row[j] ?? 0) + 1, (row[j - 1] ?? 0) + 1, prev + cost);
      prev = temp;
    }
  }
  return row[b.length] ?? 0;
}

function nearToken(query: string, hay: string): boolean {
  if (query.length < 3) return false;
  const tokens = hay.split(' ').filter((token) => token.length >= 3);
  return tokens.some((token) => {
    const dist = levenshtein(query, token);
    return dist > 0 && dist <= Math.max(1, Math.floor(query.length * 0.25));
  });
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
      if (hits === 0 && qTokens.some((token) => nearToken(token, hay))) score += 12;
      if (qDigits.length >= 3 && hay.replace(/\D/g, '').includes(qDigits)) score += 50;
      return { record, score };
    })
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score || a.record.title.localeCompare(b.record.title, 'he'));

  return scored.slice(0, limit).map((row) => row.record);
}
