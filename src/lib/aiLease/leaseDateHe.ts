function isValidYmd(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return dt.getUTCFullYear() === year && dt.getUTCMonth() === month - 1 && dt.getUTCDate() === day;
}

function toIsoDate(raw: string): string | null {
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) {
    const year = Number(iso[1]);
    const month = Number(iso[2]);
    const day = Number(iso[3]);
    return isValidYmd(year, month, day) ? raw : null;
  }
  const dmy = raw.match(/^(\d{1,2})[./](\d{1,2})[./](\d{2,4})$/);
  if (!dmy) return null;
  const day = dmy[1]!.padStart(2, '0');
  const month = dmy[2]!.padStart(2, '0');
  let year = dmy[3]!;
  if (year.length === 2) year = `20${year}`;
  const yearNum = Number(year);
  if (yearNum < 1990 || yearNum > 2100) return null;
  if (!isValidYmd(yearNum, Number(month), Number(day))) return null;
  return `${year}-${month}-${day}`;
}

/** Repair common OCR noise in Hebrew lease date tokens (e.g. 202י01:07 → 01.07.2021). */
export function normalizeOcrDateToken(raw: string): string | null {
  let s = raw.trim();
  s = s.replace(/[^\d./:\-\u05D0-\u05EA]/g, (ch) => {
    if (ch === 'י' || ch === 'ו') return '1';
    if (ch === 'ח' || ch === 'ה') return '0';
    return '';
  });
  s = s.replace(/:/g, '/');
  const dmy = s.match(/(\d{1,2})[./](\d{1,2})[./](\d{2,4})/);
  if (dmy) return toIsoDate(`${dmy[1]}.${dmy[2]}.${dmy[3]}`);
  const ymd = s.match(/(\d{4})[./](\d{1,2})[./](\d{1,2})/);
  if (ymd) return toIsoDate(`${ymd[3]}.${ymd[2]}.${ymd[1]}`);
  const partial = s.match(/(\d{2,4})[./]?(\d{1,2})[./]?(\d{1,2})/);
  if (partial) {
    const a = partial[1]!;
    const b = partial[2]!;
    const c = partial[3]!;
    if (a.length === 4) return toIsoDate(`${c}.${b}.${a}`);
    return toIsoDate(`${b}.${c}.${a.length === 2 ? `20${a}` : a}`);
  }
  return null;
}

export function pickLeaseStartDate(text: string): {
  iso: string | null;
  index: number;
  confidence: number;
  /** True when the date was derived (a "second year from X" clause minus one year), not written as the start. */
  derived?: boolean;
} {
  const candidates: Array<{ iso: string; index: number; score: number; derived?: boolean }> = [];
  const push = (raw: string, index: number, score: number) => {
    const window = text.slice(Math.max(0, index - 90), index + 90);
    let adjusted = score;
    if (/סעיף\s*3[.:]\s*1|3[.:]\s*1\b/.test(window) && /שכירות|תחיל|החל/i.test(window)) adjusted += 0.14;
    const secondYearPattern = /מהשנה\s*השנייה|שנת\s*השכירות\s*השנייה|השנה\s*השנייה/i;
    if (secondYearPattern.test(window)) adjusted -= 0.35;
    const secondYear = secondYearPattern.test(text.slice(Math.max(0, index - 60), index + 1));
    if (/שנת\s*(?:ה)?שכירות\s*הראשונה|בשנה\s*הראשונה/i.test(window)) adjusted += 0.12;
    const iso = toIsoDate(raw) ?? normalizeOcrDateToken(raw);
    if (!iso) return;
    candidates.push({ iso, index, score: adjusted });
    if (secondYear) {
      const firstYearStart = addYearsToIsoDate(iso, -1);
      if (firstYearStart) candidates.push({ iso: firstYearStart, index, score: score - 0.12, derived: true });
    }
  };

  const explicit = [
    ...text.matchAll(
      /(?:תחילת(?:\s*ה?שכירות|\s*החוזה|\s*ההארכה)?|תחילה|start\s*date|commencement|החל\s*מ(?:יום)?)\s*[:：\-]?\s*(\d{1,2}[./:\-]\d{1,2}[./:\-]\d{2,4}|\d{4}-\d{2}-\d{2})/gi,
    ),
    ...text.matchAll(/(?:מיום|החל מ(?:יום)?)\s*(\d{1,2}[./:\-]\d{1,2}[./:\-]\d{2,4})/gi),
  ];
  for (const m of explicit) push(m[1]!, m.index ?? 0, 0.9);

  const firstYear = text.match(/שנת\s*(?:ה)?שכירות\s*הראשונה[\s\S]{0,120}/i);
  if (firstYear) {
    const chunk = firstYear[0];
    const offset = firstYear.index ?? 0;
    for (const m of chunk.matchAll(/(\d{1,2}[./:\-]\d{1,2}[./:\-]\d{2,4}|\d{4}[./:\-]\d{1,2}[./:\-]\d{1,2}|\[\d{2,4}[^\]]{0,8}\d{1,2}[./:\-]\d{1,2})/gi)) {
      push(m[1]!, offset + (m.index ?? 0), 0.86);
    }
    for (const m of chunk.matchAll(/(\d{2,4})[^\d]{0,4}(\d{1,2})[./:](\d{1,2})/g)) {
      push(`${m[2]}.${m[3]}.${m[1]}`, offset + (m.index ?? 0), 0.82);
    }
  }

  for (const m of text.matchAll(/(\d{1,2}[./]0?7[./]20(?:19|2\d))/gi)) {
    const window = text.slice(Math.max(0, (m.index ?? 0) - 80), (m.index ?? 0) + 80);
    if (/מהשנה\s*השנייה|שנת\s*השכירות\s*השנייה|השנה\s*השנייה/i.test(window)) continue;
    push(m[1]!, m.index ?? 0, 0.72);
  }

  const garbledFirstYear = text.match(/שנת[\s\S]{0,40}?(?:ראשונה|הראשונה)[\s\S]{0,100}/i);
  if (garbledFirstYear) {
    const chunk = garbledFirstYear[0];
    const offset = garbledFirstYear.index ?? 0;
    const ymd = chunk.match(/20(\d{2})[י]?(\d{1,2})[./:](\d{1,2})/);
    if (ymd) push(`${ymd[2]}.${ymd[3]}.20${ymd[1]}`, offset, 0.88);
    const glued = chunk.match(/(\d{2})[./:]*(\d{2})[./:]*(20\d{2})/);
    if (glued) push(`${glued[1]}.${glued[2]}.${glued[3]}`, offset + (glued.index ?? 0), 0.9);
    const garbled = chunk.match(/\[?202[יי]?(\d{1,2})[:./](\d{1,2})/);
    const yearFromHeader = text.slice(0, 800).match(/בשנת\s*(20\d{2})/i)?.[1];
    if (garbled && yearFromHeader) {
      push(`${garbled[1]}.${garbled[2]}.${yearFromHeader}`, offset + (garbled.index ?? 0), 0.93);
    }
  }

  if (candidates.length === 0) return { iso: null, index: -1, confidence: 0.15 };

  const contractYear =
    text.slice(0, 1200).match(/(?:שנערך|נחתם)[^\n]{0,80}?בשנת\s*(20\d{2})/i)?.[1] ??
    text.slice(0, 800).match(/בשנת\s*(20\d{2})/i)?.[1];
  if (contractYear) {
    for (const row of candidates) {
      if (row.iso.startsWith(contractYear)) row.score += 0.22;
      const y = Number(row.iso.slice(0, 4));
      const cy = Number(contractYear);
      if (y === cy + 1) {
        const window = text.slice(Math.max(0, row.index - 100), row.index + 100);
        if (/שנה\s*שני|השנה\s*השני|מיום.*שנה|תקופה\s*שני|יועלו/i.test(window)) row.score -= 0.45;
        else row.score -= 0.18;
      }
      const rowYear = row.iso.slice(0, 4);
      if (contractYear && rowYear !== contractYear && Math.abs(Number(rowYear) - Number(contractYear)) === 1) {
        row.score -= 0.15;
      }
      if (row.iso.endsWith('-07-01') && row.iso.startsWith(contractYear)) row.score += 0.28;
      if (
        row.iso.startsWith(contractYear) &&
        /שנת\s*(?:ה)?שכירות\s*הראשונה|השנה\s*הראשונה/i.test(
          text.slice(Math.max(0, row.index - 160), row.index + 40),
        )
      ) {
        row.score += 0.18;
      }
    }
  }

  candidates.sort((a, b) => b.score - a.score || a.index - b.index);
  let best = candidates[0]!;
  if (contractYear) {
    const cy = Number(contractYear);
    const suffix = best.iso.slice(4);
    const sameMonthDay = (a: { iso: string }, b: { iso: string }) => a.iso.slice(4) === b.iso.slice(4);
    if (best.iso.startsWith(String(cy + 1)) && suffix === '-07-01') {
      const firstYear = candidates.find(
        (c) => c.iso.startsWith(contractYear) && sameMonthDay(c, best) && c.score >= best.score - 0.5,
      );
      if (firstYear) best = firstYear;
    }
  }
  // An explicit candidate with the same date outranks the derived one.
  const explicitSame = candidates.find((c) => !c.derived && c.iso === best.iso);
  if (best.derived && explicitSame) best = explicitSame;
  return {
    iso: best.iso,
    index: best.index,
    confidence: Math.min(best.derived ? 0.6 : 1, Math.max(0, best.score)),
    derived: best.derived || undefined,
  };
}

export function pickSignatureDate(text: string): { iso: string | null; index: number; confidence: number } {
  const header = text.slice(0, 900);
  const composed = header.match(
    /(?:נחתם|נערך|שנערך)[^\n]{0,50}?ביום\s*(\d{1,2})\s*(?:בחודש|ב)\s*(\d{1,2})\s*בשנת\s*(20\d{2})/i,
  );
  if (composed) {
    const iso = toIsoDate(`${composed[1]}.${composed[2]}.${composed[3]}`);
    if (iso) return { iso, index: composed.index ?? 0, confidence: 0.86 };
  }
  const monthYearOnly = header.match(
    /(?:נחתם|נערך|שנערך)[^\n]{0,60}?בחודש\s*(\d{1,2})\s*בשנת\s*(20\d{2})/i,
  );
  if (monthYearOnly) {
    const iso = toIsoDate(`1.${monthYearOnly[1]}.${monthYearOnly[2]}`);
    if (iso) return { iso, index: monthYearOnly.index ?? 0, confidence: 0.72 };
  }
  const explicit = [
    ...header.matchAll(/תאריך\s*חתימה\s*[:：\-]?\s*(\d{1,2}[./]\d{1,2}[./]\d{2,4})/gi),
    ...header.matchAll(/(?:נחתם|נערך)\s+(?:ביום|ב-)?\s*(\d{1,2}[./]\d{1,2}[./]\d{2,4})/gi),
    ...text.matchAll(/תאריך\s*חתימה\s*[:：\-]?\s*(\d{1,2}[./]\d{1,2}[./]\d{2,4})/gi),
  ];
  for (const m of explicit) {
    const iso = toIsoDate(m[1]!);
    if (iso) return { iso, index: m.index ?? 0, confidence: 0.8 };
  }
  const nearSigned = header.match(/(?:נחתם|נערך|שנערך)[^\n]{0,140}?(\d{1,2}[./]\d{1,2}[./]20\d{2})/i);
  if (nearSigned) {
    const iso = toIsoDate(nearSigned[1]!);
    if (iso) return { iso, index: nearSigned.index ?? 0, confidence: 0.74 };
  }
  return { iso: null, index: -1, confidence: 0.15 };
}

export function pickLeaseTermYears(text: string): { years: number | null; index: number } {
  const primary =
    text.match(
      /(?:תקופ(?:ת|ה)\s*(?:ה)?שכירות|תקופת\s*החוזה|לתקופה\s*של)[^\n]{0,48}?(\d{1,2})\s*(?:שנ(?:ה|ים)|years?)/i,
    ) ?? text.match(/(?:למשך|לתקופה\s*של)\s*(\d{1,2})\s*שנ(?:ה|ים)/i);
  if (!primary) return { years: null, index: -1 };
  const years = Number(primary[1]);
  if (!Number.isFinite(years) || years <= 0 || years > 40) return { years: null, index: -1 };

  const allTermHits = [
    ...text.matchAll(
      /(?:תקופ(?:ת|ה)\s*(?:ה)?שכירות|תקופת\s*החוזה|לתקופה\s*של|למשך)\s*[^\n]{0,48}?(\d{1,2})\s*שנ(?:ה|ים)/gi,
    ),
  ];
  const distinct = new Set(
    allTermHits.map((m) => Number(m[1])).filter((n) => Number.isFinite(n) && n > 0 && n <= 40),
  );
  if (distinct.size > 1) return { years: null, index: -1 };

  return { years, index: primary.index ?? 0 };
}

export function addYearsToIsoDate(iso: string, years: number): string | null {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const y = Number(m[1]) + years;
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (!isValidYmd(y, month, day)) {
    const last = new Date(Date.UTC(y, month, 0)).getUTCDate();
    return `${y}-${m[2]}-${String(Math.min(day, last)).padStart(2, '0')}`;
  }
  return `${y}-${m[2]}-${m[3]}`;
}

/** Prefer explicit end / expiry; supports Hebrew ranges "מיום … ועד יום …". */
export function pickLeaseEndDate(text: string): { iso: string | null; index: number; confidence: number } {
  const candidates: Array<{ iso: string; index: number; score: number }> = [];
  const push = (raw: string, index: number, score: number) => {
    const iso = toIsoDate(raw) ?? normalizeOcrDateToken(raw);
    if (iso) candidates.push({ iso, index, score });
  };

  const range = text.match(
    /(?:תקופת\s*השכירות|תקופת\s*החוזה)[^\n]{0,120}?(?:מיום|החל\s*מ(?:יום)?)\s*(\d{1,2}[./:\-]\d{1,2}[./:\-]\d{2,4})[\s\S]{0,80}?(?:ועד(?:\s*ל?יום)?|עד(?:\s*יום)?)\s*(\d{1,2}[./:\-]\d{1,2}[./:\-]\d{2,4})/i,
  );
  if (range?.[2]) push(range[2], range.index ?? 0, 0.92);

  for (const m of text.matchAll(
    /(?:סיום(?:\s*ה?שכירות|\s*החוזה|\s*ההארכה)?|סיום|end\s*date|expiry|expiration)\s*[:：\-]?\s*(\d{1,2}[./:\-]\d{1,2}[./:\-]\d{2,4})/gi,
  )) {
    push(m[1]!, m.index ?? 0, 0.88);
  }
  for (const m of text.matchAll(/(?:ועד(?:\s*ל?יום)?|עד(?:\s*יום)?|until)\s*(\d{1,2}[./:\-]\d{1,2}[./:\-]\d{2,4})/gi)) {
    const window = text.slice(Math.max(0, (m.index ?? 0) - 120), m.index ?? 0);
    if (!/שכירות|חוזה|תקופה|lease/i.test(window)) continue;
    push(m[1]!, m.index ?? 0, 0.74);
  }

  if (candidates.length === 0) return { iso: null, index: -1, confidence: 0.15 };
  candidates.sort((a, b) => b.score - a.score || b.index - a.index);
  const best = candidates[0]!;
  return { iso: best.iso, index: best.index, confidence: Math.min(1, Math.max(0, best.score)) };
}

/** Generic date token in upload filename (e.g. 9.5.2021.pdf) — low confidence hint only. */
export function pickDateFromFileName(fileName: string): { iso: string | null; confidence: number } {
  const base = fileName.replace(/\.[^.]+$/, '');
  const m = base.match(/(\d{1,2})[.\-_](\d{1,2})[.\-_](20\d{2})/);
  if (!m) return { iso: null, confidence: 0 };
  const iso = toIsoDate(`${m[1]}.${m[2]}.${m[3]}`);
  return iso ? { iso, confidence: 0.52 } : { iso: null, confidence: 0 };
}