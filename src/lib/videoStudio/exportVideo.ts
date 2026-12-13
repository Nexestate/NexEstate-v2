import { detectVideoExportCapabilities } from './browserCapabilities';
import { renderSlideToCanvas } from './renderSlide';
import type { VideoStudioContent, VideoStudioProject } from './types';

export type ExportProgress = { phase: 'recording' | 'done'; percent: number };

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

export async function exportProjectToVideoBlob(
  project: VideoStudioProject,
  content: VideoStudioContent,
  onProgress?: (p: ExportProgress) => void,
): Promise<Blob> {
  const caps = detectVideoExportCapabilities();
  if (!caps.supported || !caps.preferredMimeType) {
    throw new Error(caps.notes.join(' · ') || 'export_not_supported');
  }
  if (project.slides.length === 0) throw new Error('no_slides');

  const canvas = document.createElement('canvas');
  const totalMs = project.slides.reduce((s, sl) => s + sl.durationMs + project.transitionMs, 0);
  await renderSlideToCanvas(canvas, project, 0, content);
  const stream = canvas.captureStream(30);
  const recorder = new MediaRecorder(stream, {
    mimeType: caps.preferredMimeType,
    videoBitsPerSecond: 4_000_000,
  });
  const chunks: Blob[] = [];

  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  recorder.start(250);
  let elapsed = 0;

  for (let i = 0; i < project.slides.length; i++) {
    await renderSlideToCanvas(canvas, project, i, content);
    const slide = project.slides[i];
    await sleep(slide.durationMs);
    elapsed += slide.durationMs;
    onProgress?.({ phase: 'recording', percent: Math.min(99, Math.round((elapsed / totalMs) * 100)) });
    if (i < project.slides.length - 1 && project.transitionMs > 0) {
      await sleep(project.transitionMs);
      elapsed += project.transitionMs;
    }
  }

  return new Promise((resolve, reject) => {
    recorder.onstop = () => {
      onProgress?.({ phase: 'done', percent: 100 });
      resolve(new Blob(chunks, { type: caps.preferredMimeType! }));
    };
    recorder.onerror = () => reject(new Error('recorder_error'));
    recorder.stop();
  });
}

export function extensionForMime(mime: string | null): string {
  if (!mime) return 'webm';
  return mime.includes('mp4') ? 'mp4' : 'webm';
}