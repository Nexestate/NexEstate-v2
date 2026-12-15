/** Fires once when the visitor finishes or reaches ~90% of marketing listing video. */
export function bindMarketingVideoComplete(
  el: HTMLVideoElement,
  onComplete: () => void,
): () => void {
  let fired = false;
  const fire = () => {
    if (fired) return;
    fired = true;
    onComplete();
  };
  const onEnded = () => fire();
  const onTimeUpdate = () => {
    const d = el.duration;
    if (!Number.isFinite(d) || d < 1) return;
    if (el.currentTime / d >= 0.9) fire();
  };
  el.addEventListener('ended', onEnded);
  el.addEventListener('timeupdate', onTimeUpdate);
  return () => {
    el.removeEventListener('ended', onEnded);
    el.removeEventListener('timeupdate', onTimeUpdate);
  };
}