/** Page and clause indexing for full-document audit (parser/heuristics — not generative AI). */

export type DocumentClause = {
  clauseId: string | null;
  page: number;
  text: string;
  startOffset: number;
};

export type LeaseDocumentIndex = {
  pages: string[];
  clauses: DocumentClause[];
  fullText: string;
};

const PAGE_SPLIT = /---\s*עמוד\s*(\d+)/gi;

export function indexLeaseDocumentText(documentText: string | null | undefined): LeaseDocumentIndex | null {
  const fullText = (documentText ?? '').trim();
  if (!fullText) return null;

  const pages: string[] = [];
  const parts = fullText.split(PAGE_SPLIT);
  if (parts.length <= 1) {
    pages.push(fullText);
  } else {
    for (let i = 1; i < parts.length; i += 2) {
      const body = parts[i + 1] ?? '';
      pages.push(body.trim());
    }
    if (pages.length === 0) pages.push(fullText);
  }

  const clauses: DocumentClause[] = [];
  let offset = 0;
  for (let pageIndex = 0; pageIndex < pages.length; pageIndex += 1) {
    const pageText = pages[pageIndex] ?? '';
    const page = pageIndex + 1;
    const chunks = pageText.split(/\n(?=\s*\d{1,2}(?:\.\d+)*\s)/);
    for (const chunk of chunks) {
      const trimmed = chunk.trim();
      if (!trimmed) continue;
      const clauseMatch = trimmed.match(/^(\d{1,2}(?:\.\d+)*)\s/);
      clauses.push({
        clauseId: clauseMatch?.[1] ?? null,
        page,
        text: trimmed,
        startOffset: offset,
      });
      offset += trimmed.length;
    }
  }

  return { pages, clauses, fullText };
}

/** Find snippets that may override another clause (Hebrew lease boilerplate). */
export function findOverrideClauses(index: LeaseDocumentIndex): DocumentClause[] {
  const patterns = [/על\s*אף\s*האמור/i, /למרות\s*האמור/i, /יחולו\s*במקום/i, /יעמוד\s*על/i, /סכום\s*מוסכם/i];
  return index.clauses.filter((c) => patterns.some((p) => p.test(c.text)));
}

export function searchDocumentContext(index: LeaseDocumentIndex, pattern: RegExp, limit = 5): DocumentClause[] {
  return index.clauses.filter((c) => pattern.test(c.text)).slice(0, limit);
}