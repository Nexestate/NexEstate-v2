import type { AiLeaseExtractionFields } from './types';

function pageAt(text: string, index: number): number {
  const before = text.slice(0, Math.max(0, index));
  const markers = [...before.matchAll(/--- עמוד (\d+) ---/g)];
  if (markers.length === 0) return 1;
  const last = Number(markers[markers.length - 1]?.[1]);
  return Number.isInteger(last) && last >= 1 ? last : 1;
}

function gushContextScore(text: string, index: number): number {
  const window = text.slice(Math.max(0, index - 80), index + 120);
  let score = 0;
  if (/גוש\s*[:：]?/i.test(window)) score += 3;
  if (/חלק(?:ה|ות)/i.test(window)) score += 2;
  if (/מקרקעין|הנכס|המושכר|רישום|טאבו/i.test(window)) score += 2;
  if (/rent|schedule|מדרג/i.test(window)) score -= 3;
  return score;
}

export function extractCadastralGush(text: string): AiLeaseExtractionFields['cadastral_gush'] | undefined {
  const hits = [...text.matchAll(/גוש\s*[:：]?\s*(\d{3,6})/gi)];
  if (hits.length === 0) return undefined;
  const best = hits
    .map((hit) => ({
      value: hit[1]!,
      index: hit.index ?? 0,
      score: gushContextScore(text, hit.index ?? 0),
      snippet: hit[0].trim(),
    }))
    .sort((a, b) => b.score - a.score || a.index - b.index)[0];
  if (!best) return undefined;
  return {
    value: best.value,
    source_page: pageAt(text, best.index),
    confidence: best.score >= 3 ? 0.88 : 0.72,
    value_kind: 'extracted',
    source_snippet: best.snippet,
  };
}

export function extractCadastralPlots(text: string): AiLeaseExtractionFields['cadastral_plots'] | undefined {
  const listHit = text.match(
    /חלק(?:ה|ות)\s*[:：]?\s*(\d{1,4}(?:\s*(?:,|ו[־\-]?)\s*\d{1,4})+)/i,
  );
  const ids = new Set<string>();
  if (listHit?.[1]) {
    for (const id of listHit[1].match(/\d{1,4}/g) ?? []) ids.add(id);
  }
  for (const hit of text.matchAll(/חלק(?:ה|ות)\s*[:：]?\s*(\d{1,4})/gi)) {
    if (hit[1]) ids.add(hit[1]);
  }
  if (ids.size === 0) return undefined;
  const firstIndex = listHit?.index ?? text.search(/חלק(?:ה|ות)/i);
  return {
    value: [...ids].slice(0, 8).join(', '),
    source_page: pageAt(text, firstIndex >= 0 ? firstIndex : 0),
    confidence: 0.84,
    value_kind: 'extracted',
    source_snippet: (listHit?.[0] ?? `חלקות ${[...ids].join(', ')}`).trim(),
  };
}