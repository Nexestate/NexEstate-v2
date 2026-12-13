export type VideoExportCapabilities = {
  supported: boolean;
  captureStream: boolean;
  mediaRecorder: boolean;
  preferredMimeType: string | null;
  notes: string[];
};

const CANDIDATE_MIMES = [
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/webm',
  'video/mp4',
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