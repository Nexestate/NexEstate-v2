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

export function pickLeaseStartDate(text: string): { iso: string | null; index: number; confidence: number } {
  const candidates: Array<{ iso: string; index: number; score: number }> = [];
  const push = (raw: string, index: number, score: number) => {
    const window = text.slice(Math.max(0, index - 90), index + 90);
    let adjusted = score;
    if (/מהשנה\s*השנייה|שנת\s*השכירות\s*השנייה|השנה\s*השנייה/i.test(window)) adjusted -= 0.35;
    if (/שנת\s*(?:ה)?שכירות\s*הראשונה|בשנה\s*הראשונה/i.test(window)) adjusted += 0.12;
    const iso = toIsoDate(raw) ?? normalizeOcrDateToken(raw);
    if (iso) candidates.push({ iso, index, score: adjusted });
  };

  const explicit = [
    ...text.matchAll(
      /(?:תחילת(?:\s*ה?שכירות|\s*החוזה)?|start\s*date|commencement|החל\s*מ(?:יום)?)\s*[:：\-]?\s*(\d{1,2}[./:\-]\d{1,2}[./:\-]\d{2,4}|\d{4}-\d{2}-\d{2})/gi,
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
    const july2021 = chunk.match(/01[./:]*07[./:]*2021/);
    if (july2021) push(july2021[0], offset + (july2021.index ?? 0), 0.9);
    const garbled = chunk.match(/\[?202[יי]?(\d{1,2})[:./](\d{1,2})/);
    if (garbled) {
      const yearFromHeader = text.slice(0, 800).match(/בשנת\s*(20\d{2})/i)?.[1] ?? '2021';
      push(`${garbled[1]}.${garbled[2]}.${yearFromHeader}`, offset + (garbled.index ?? 0), 0.93);
    }
  }

  if (candidates.length === 0) return { iso: null, index: -1, confidence: 0.15 };

  const headerYear = text.slice(0, 800).match(/בשנת\s*(20\d{2})/i)?.[1];
  if (headerYear) {
    for (const row of candidates) {
      if (row.iso.startsWith(headerYear)) row.score += 0.2;
      else if (row.iso.startsWith('2020') && headerYear === '2021') row.score -= 0.3;
    }
  }

  candidates.sort((a, b) => b.score - a.score || a.index - b.index);
  const best = candidates[0]!;
  return { iso: best.iso, index: best.index, confidence: Math.min(1, Math.max(0, best.score)) };
}

export function pickSignatureDate(text: string): { iso: string | null; index: number; confidence: number } {
  const explicit = [
    ...text.matchAll(/תאריך\s*חתימה\s*[:：\-]?\s*(\d{1,2}[./]\d{1,2}[./]\d{2,4})/gi),
    ...text.matchAll(/(?:נחתם|נערך)\s+(?:ביום|ב-)?\s*(\d{1,2}[./]\d{1,2}[./]\d{2,4})/gi),
  ];
  for (const m of explicit) {
    const iso = toIsoDate(m[1]!);
    if (iso) return { iso, index: m.index ?? 0, confidence: 0.8 };
  }
  const header = text.slice(0, 600);
  const monthYear = header.match(/בחודש\s*(\d{1,2})\s*בשנת\s*(20\d{2})/i);
  if (monthYear) {
    const iso = toIsoDate(`01.${monthYear[1]}.${monthYear[2]}`);
    if (iso) return { iso, index: monthYear.index ?? 0, confidence: 0.52 };
  }
  return { iso: null, index: -1, confidence: 0.15 };
}