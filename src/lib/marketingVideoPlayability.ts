/** בדיקת נגינה בדפדפן לפני הצגת הצלחת העלאה (לא המרה בשרת). */

const PLAYABILITY_TIMEOUT_MS = 20_000;

function videoLooksPlayable(video: HTMLVideoElement): boolean {
  if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) return true;
  return Number.isFinite(video.duration) && video.duration > 0;
}

export async function probeVideoFilePlayable(file: File): Promise<boolean> {
  if (typeof document === 'undefined') return true;
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.preload = 'auto';
    video.muted = true;
    video.playsInline = true;
    const url = URL.createObjectURL(file);
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(url);
      video.removeAttribute('src');
      video.load();
      resolve(ok);
    };
    const timer = window.setTimeout(() => finish(false), PLAYABILITY_TIMEOUT_MS);
    const signalOk = () => {
      if (!videoLooksPlayable(video)) return;
      window.clearTimeout(timer);
      finish(true);
    };
    video.onloadedmetadata = signalOk;
    video.onloadeddata = signalOk;
    video.oncanplay = signalOk;
    video.onerror = () => {
      window.clearTimeout(timer);
      finish(false);
    };
    video.src = url;
  });
}