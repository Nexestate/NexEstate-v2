/** Light cleanup for OCR snippets shown to users (not for parser input). */
export function cleanupOcrDisplayText(raw: string | null | undefined): string {
  if (!raw?.trim()) return '';
  return raw
    .replace(/[\u200e\u200f\u202a-\u202e]/g, '')
    .replace(/[^\S\r\n]+/g, ' ')
    .replace(/\s*([.,;:])\s*/g, '$1 ')
    // Rejoin letter-spaced OCR ("ה צ מ ד ה") only — ordinary word spacing must survive.
    .replace(/(?:^|(?<=\s))[א-ת](?: [א-ת]){2,}(?=\s|$)/g, (run) => run.replace(/ /g, ''))
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** True when a short snippet is mostly OCR noise rather than readable Hebrew/English/numbers. */
export function displayTextLooksGarbled(text: string | null | undefined): boolean {
  const tokens = (text ?? '').split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return false;
  let readable = 0;
  for (const t of tokens) {
    const core = t.replace(/^[("'״׳\-]+|[)"'״׳.,:;\-]+$/g, '');
    if (/^[\u05D0-\u05EA"״'׳]{2,}$/.test(core) && /[\u05D0-\u05EA]{2}/.test(core)) readable += 1;
    else if (/^[A-Za-z]{2,}$/.test(core) || /^[\d.,/%₪\-]+$/.test(core)) readable += 1;
    else if (/^[ובהלמשכ]$/.test(core)) readable += 0.5;
  }
  return readable / tokens.length < 0.6;
}
