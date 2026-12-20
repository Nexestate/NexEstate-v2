import type { AiLeaseExtractionFields } from './types';

function pageAt(text: string, index: number): number {
  const before = text.slice(0, Math.max(0, index));
  const markers = [...before.matchAll(/--- עמוד (\d+) ---/g)];
  if (markers.length === 0) return 1;
  const last = Number(markers[markers.length - 1]?.[1]);
  return Number.isInteger(last) && last >= 1 ? last : 1;
}

export function extractCadastralGush(text: string): AiLeaseExtractionFields['cadastral_gush'] | undefined {
  const hit = text.match(/גוש\s*[:：]?\s*(\d{3,6})/i);
  if (!hit?.[1]) return undefined;
  return {
    value: hit[1],
    source_page: pageAt(text, hit.index ?? 0),
    confidence: 0.86,
    value_kind: 'extracted',
    source_snippet: hit[0].trim(),
  };
}

export function extractCadastralPlots(text: string): AiLeaseExtractionFields['cadastral_plots'] | undefined {
  const plots = [...text.matchAll(/חלק(?:ה|ות)\s*[:：]?\s*(\d{1,4})/gi)];
  if (plots.length === 0) return undefined;
  const first = plots[0];
  return {
    value: plots.map((m) => m[1]).slice(0, 8).join(', '),
    source_page: pageAt(text, first?.index ?? 0),
    confidence: 0.84,
    value_kind: 'extracted',
    source_snippet: plots[0]?.[0]?.trim(),
  };
}