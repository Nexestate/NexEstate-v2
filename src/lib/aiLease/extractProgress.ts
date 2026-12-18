export type LeaseExtractStage =
  | 'open'
  | 'text'
  | 'render'
  | 'assets'
  | 'ocr'
  | 'merge'
  | 'upload'
  | 'match';

export type LeaseExtractProgress = {
  stage: LeaseExtractStage;
  stageHe: string;
  page: number | null;
  pageCount: number | null;
  pagesDone: number;
  pagesTotal: number | null;
  /** Real completion ratio when measurable; otherwise null. */
  percent: number | null;
};

export function stageLabelHe(stage: LeaseExtractStage): string {
  switch (stage) {
    case 'upload':
      return 'שומר את הקובץ';
    case 'open':
      return 'פותח את המסמך';
    case 'text':
      return 'קורא טקסט מהעמודים';
    case 'render':
      return 'מכין עמוד לקריאה';
    case 'assets':
      return 'טוען את רכיבי הקריאה בעברית';
    case 'ocr':
      return 'קורא סריקה בעמוד';
    case 'merge':
      return 'מאחד את תוכן המסמך';
    case 'match':
      return 'מתאים שוכר, נכס ויחידה';
    default:
      return 'מעבד את המסמך';
  }
}

export function measurablePercent(done: number, total: number, start: number, span: number): number | null {
  if (!Number.isFinite(done) || !Number.isFinite(total) || total <= 0) return null;
  const ratio = Math.min(1, Math.max(0, done / total));
  return Math.round(start + ratio * span);
}
