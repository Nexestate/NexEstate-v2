export type DetectedLeaseDocumentKind = 'lease' | 'annex' | 'extension';

/** Classify a lease document from its own wording. Does not write to the database. */
export function detectLeaseDocumentKind(text: string, fileName = ''): DetectedLeaseDocumentKind {
  const haystack = `${fileName}\n${text}`.slice(0, 2500);
  if (/(?:^|\n)\s*(?:נספח|תוספת להסכם|amendment|addendum)\b/i.test(haystack) || /נספח לחוזה/i.test(haystack)) {
    return 'annex';
  }
  if (/(?:הארכת\s*(?:ה)?(?:חוזה|שכירות)|הסכם הארכה|lease\s*extension|renewal\s*agreement)/i.test(haystack)) {
    return 'extension';
  }
  return 'lease';
}
