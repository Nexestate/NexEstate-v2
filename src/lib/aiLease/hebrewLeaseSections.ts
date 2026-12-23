/**
 * Lightweight Hebrew section structure — no external AI, no translation.
 * Splits numbered clauses (סעיף / סעיפים) for contextual extraction.
 */

export type LeaseTextSection = {
  id: string;
  title: string;
  body: string;
  startIndex: number;
};

const SECTION_START =
  /(?:^|\n)\s*(?:(?:סעיף|ס'\s*|סעיפים\s*)(\d{1,3}(?:\.\d{1,2})?)|(\d{1,2}\.\d{1,2})|(\d{1,2}))\s*[.:()\-–—]+\s*([^\n]{0,120})?/gim;

export function splitHebrewLeaseSections(text: string): LeaseTextSection[] {
  const hits: Array<{ id: string; title: string; index: number }> = [];
  let m: RegExpExecArray | null;
  const re = new RegExp(SECTION_START.source, SECTION_START.flags);
  while ((m = re.exec(text))) {
    const raw = m[1] ?? m[2] ?? m[3];
    if (!raw) continue;
    hits.push({
      id: raw,
      title: (m[4] ?? '').trim(),
      index: m.index,
    });
  }
  if (hits.length === 0) {
    return [{ id: '0', title: 'מסמך', body: text, startIndex: 0 }];
  }
  const sections: LeaseTextSection[] = [];
  for (let i = 0; i < hits.length; i++) {
    const cur = hits[i]!;
    const end = i + 1 < hits.length ? hits[i + 1]!.index : text.length;
    sections.push({
      id: cur.id,
      title: cur.title || `סעיף ${cur.id}`,
      body: text.slice(cur.index, end),
      startIndex: cur.index,
    });
  }
  return sections;
}

/** Find section bodies whose title or content match keywords (e.g. שטח, דמי שכירות). */
export function sectionsMatching(text: string, keywords: RegExp): string {
  return splitHebrewLeaseSections(text)
    .filter((s) => keywords.test(s.title) || keywords.test(s.body.slice(0, 400)))
    .map((s) => s.body)
    .join('\n');
}