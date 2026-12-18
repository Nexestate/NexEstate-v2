export type PdfTextItemLike = {
  str?: string;
  transform?: number[];
  width?: number;
};

type Positioned = { str: string; x: number; y: number };

function itemPos(item: PdfTextItemLike): Positioned | null {
  const str = (item.str ?? '').replace(/\s+/g, ' ').trim();
  if (!str) return null;
  const transform = item.transform ?? [];
  return { str, x: Number(transform[4] ?? 0), y: Number(transform[5] ?? 0) };
}

/** Rebuild reading order: top-to-bottom, then RTL right-to-left within a line. */
export function layoutPdfPageText(items: PdfTextItemLike[], rtl = true): string {
  const positioned = items.map(itemPos).filter((row): row is Positioned => row != null);
  if (positioned.length === 0) return '';
  const lines: Positioned[][] = [];
  const sorted = [...positioned].sort((a, b) => b.y - a.y || (rtl ? b.x - a.x : a.x - b.x));
  for (const item of sorted) {
    const line = lines.find((row) => Math.abs((row[0]?.y ?? 0) - item.y) <= 3.2);
    if (line) line.push(item);
    else lines.push([item]);
  }
  return lines
    .map((line) =>
      line
        .sort((a, b) => (rtl ? b.x - a.x : a.x - b.x))
        .map((item) => item.str)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .filter(Boolean)
    .join('\n');
}

export function looksLikeFloorPlanPage(text: string, itemCount: number): boolean {
  const compact = text.replace(/\s+/g, '');
  if (compact.length >= 80) return false;
  if (/(תשריט|תוכנית\s*הנכס|floor\s*plan|נספח\s*א)/i.test(text)) return true;
  return itemCount > 0 && compact.length < 40;
}
