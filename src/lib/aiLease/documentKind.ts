/** Upload surface type for pilot labeling (no real OCR). */
export type AiLeaseUploadDocumentKind = 'pdf' | 'docx' | 'scan' | 'json';

export function inferUploadDocumentKind(fileName: string): AiLeaseUploadDocumentKind {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.docx')) return 'docx';
  if (lower.includes('-scan.') || lower.includes('.scan.') || /scan\.pdf$/i.test(lower)) return 'scan';
  if (/\.(png|jpe?g|webp)$/i.test(lower)) return 'scan';
  if (lower.endsWith('.pdf') || lower.endsWith('.txt')) return 'pdf';
  return 'pdf';
}

export function documentKindLabelHe(kind: AiLeaseUploadDocumentKind): string {
  switch (kind) {
    case 'pdf':
      return 'PDF';
    case 'docx':
      return 'DOCX';
    case 'scan':
      return 'סריקה';
    case 'json':
      return 'JSON חילוץ';
    default:
      return kind;
  }
}

export function syntheticFixtureUploadFileName(
  fixtureId: string,
  kind: AiLeaseUploadDocumentKind = 'pdf',
): string {
  switch (kind) {
    case 'json':
      return `${fixtureId}.extracted.json`;
    case 'docx':
      return `${fixtureId}.docx`;
    case 'scan':
      return `${fixtureId}-scan.pdf`;
    case 'pdf':
    default:
      return `${fixtureId}.pdf`;
  }
}
