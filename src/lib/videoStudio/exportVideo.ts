import { detectVideoExportCapabilities, formatExportContainerLabel } from './browserCapabilities';
import { buildExportTimeline, renderSlideToCanvas } from './renderSlide';
import type { VideoStudioContent, VideoStudioProject } from './types';

export type ExportProgress = { phase: 'recording' | 'done' | 'cancelled'; percent: number };

function sleep(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const t = setTimeout(() => resolve(), ms);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(t);
        reject(new DOMException('Aborted', 'AbortError'));
      },
      { once: true },
    );
  });
}

const OPENING_MS = 2200;
const CLOSING_MS = 2400;

export async function exportProjectToVideoBlob(
  project: VideoStudioProject,
  content: VideoStudioContent,
  onProgress?: (p: ExportProgress) => void,
  signal?: AbortSignal,
): Promise<Blob> {
  const caps = detectVideoExportCapabilities();
  if (!caps.supported || !caps.preferredMimeType) {
    throw new Error(caps.notes.join(' · ') || 'export_not_supported');
  }
  if (project.slides.length === 0) throw new Error('no_slides');

  const timeline = buildExportTimeline(project);
  const totalMs =
    OPENING_MS +
    CLOSING_MS +
    project.slides.reduce((s, sl) => s + sl.durationMs + project.transitionMs, 0);

  const canvas = document.createElement('canvas');
  await renderSlideToCanvas(canvas, project, 0, content, 'opening');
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

  try {
    for (const frame of timeline) {
      signal?.throwIfAborted();
      const durationMs =
        frame.kind === 'opening' ? OPENING_MS : frame.kind === 'closing' ? CLOSING_MS : project.slides[frame.slideIndex]!.durationMs;
      await renderSlideToCanvas(
        canvas,
        project,
        Math.max(0, frame.slideIndex),
        content,
        frame.kind,
      );
      await sleep(durationMs, signal);
      elapsed += durationMs;
      onProgress?.({ phase: 'recording', percent: Math.min(99, Math.round((elapsed / totalMs) * 100)) });
      if (frame.kind === 'image' && frame.slideIndex < project.slides.length - 1 && project.transitionMs > 0) {
        await sleep(project.transitionMs, signal);
        elapsed += project.transitionMs;
      }
    }
  } catch (e) {
    recorder.stop();
    onProgress?.({ phase: 'cancelled', percent: 0 });
    throw e;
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

export function exportFormatUserLabel(): string {
  const caps = detectVideoExportCapabilities();
  return formatExportContainerLabel(caps.preferredMimeType);
}