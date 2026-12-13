export type VideoExportCapabilities = {
  supported: boolean;
  captureStream: boolean;
  mediaRecorder: boolean;
  preferredMimeType: string | null;
  notes: string[];
};

const CANDIDATE_MIMES = [
  'video/mp4',
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/webm',
];

export function detectVideoExportCapabilities(): VideoExportCapabilities {
  const notes: string[] = [];
  const captureStream = typeof HTMLCanvasElement !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype;
  const mediaRecorder = typeof MediaRecorder !== 'undefined';
  let preferredMimeType: string | null = null;
  if (mediaRecorder) {
    for (const mime of CANDIDATE_MIMES) {
      if (MediaRecorder.isTypeSupported(mime)) {
        preferredMimeType = mime;
        break;
      }
    }
  }
  if (!captureStream) notes.push('הדפדפן לא תומך ב-captureStream על canvas');
  if (!mediaRecorder) notes.push('MediaRecorder אינו זמין');
  if (!preferredMimeType) notes.push('לא נמצא codec לייצוא — נסו Chrome או Edge עדכניים');
  const supported = captureStream && mediaRecorder && preferredMimeType != null;
  return { supported, captureStream, mediaRecorder, preferredMimeType, notes };
}

/** User-facing label — never imply MP4 when export is WebM-only. */
export function formatExportContainerLabel(preferredMimeType: string | null): string {
  if (!preferredMimeType) return 'לא נתמך';
  if (preferredMimeType.includes('mp4')) return 'MP4 (H.264)';
  if (preferredMimeType.includes('vp9')) return 'WebM (VP9)';
  if (preferredMimeType.includes('vp8')) return 'WebM (VP8)';
  return 'WebM';
}