const PAGE_MARKER = /--- עמוד (\d+) ---/;

export function splitDocumentPages(text: string): Map<number, string> {
  const pages = new Map<number, string>();
  for (const block of text.split(/(?=--- עמוד \d+ ---)/)) {
    const match = block.match(PAGE_MARKER);
    if (match) pages.set(Number(match[1]), block.trim());
  }
  return pages;
}

/**
 * Replace one page block in stored document text, leaving every other page untouched.
 * `pageText` may include its own marker; a missing page is inserted in page order.
 */
export function replaceDocumentPage(text: string, page: number, pageText: string): string {
  const body = pageText.replace(PAGE_MARKER, '').trim();
  const block = `--- עמוד ${page} ---\n${body}`;
  const pages = splitDocumentPages(text);
  if (pages.size === 0) return text.trim() ? `${text.trim()}\n\n${block}` : block;
  pages.set(page, block);
  return [...pages.entries()]
    .sort(([a], [b]) => a - b)
    .map(([, value]) => value)
    .join('\n\n');
}
