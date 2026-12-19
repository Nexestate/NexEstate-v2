function meanLuma(data: Uint8ClampedArray): number {
  let sum = 0;
  let count = 0;
  for (let i = 0; i < data.length; i += 16) {
    sum += 0.299 * data[i]! + 0.587 * data[i + 1]! + 0.114 * data[i + 2]!;
    count += 1;
  }
  return count ? sum / count : 255;
}

/** Increase contrast on a canvas copy. Faded scans keep grayscale instead of a hard binary cut. */
export function preprocessCanvasForOcr(source: HTMLCanvasElement, enhanced = false): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = source.width;
  canvas.height = source.height;
  const ctx = canvas.getContext('2d');
  const src = source.getContext('2d');
  if (!ctx || !src) return source;
  const image = src.getImageData(0, 0, source.width, source.height);
  const data = image.data;
  let min = 255;
  let max = 0;
  for (let i = 0; i < data.length; i += 4) {
    const gray = 0.299 * data[i]! + 0.587 * data[i + 1]! + 0.114 * data[i + 2]!;
    if (gray < min) min = gray;
    if (gray > max) max = gray;
  }
  const span = Math.max(1, max - min);
  const faded = enhanced || meanLuma(data) > 170 || span < 70;
  const contrast = enhanced ? 1.7 : 1.35;
  for (let i = 0; i < data.length; i += 4) {
    const gray = 0.299 * data[i]! + 0.587 * data[i + 1]! + 0.114 * data[i + 2]!;
    const stretched = ((gray - min) / span) * 255;
    const value = faded
      ? Math.max(0, Math.min(255, (stretched - 128) * contrast + 128))
      : stretched > 168
        ? 255
        : stretched < 92
          ? 0
          : stretched;
    data[i] = value;
    data[i + 1] = value;
    data[i + 2] = value;
  }
  ctx.putImageData(image, 0, 0);
  return deskewCanvas(enhanced ? denoiseCanvas(canvas) : canvas);
}

function denoiseCanvas(source: HTMLCanvasElement): HTMLCanvasElement {
  const ctx = source.getContext('2d');
  if (!ctx) return source;
  const { width, height } = source;
  const src = ctx.getImageData(0, 0, width, height);
  const out = ctx.createImageData(width, height);
  const at = (x: number, y: number) => src.data[(y * width + x) * 4] ?? 255;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const samples: number[] = [];
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const nx = Math.min(width - 1, Math.max(0, x + dx));
          const ny = Math.min(height - 1, Math.max(0, y + dy));
          samples.push(at(nx, ny));
        }
      }
      samples.sort((a, b) => a - b);
      const value = samples[4] ?? 255;
      const i = (y * width + x) * 4;
      out.data[i] = value;
      out.data[i + 1] = value;
      out.data[i + 2] = value;
      out.data[i + 3] = 255;
    }
  }
  ctx.putImageData(out, 0, 0);
  return source;
}

export function rotateCanvas(source: HTMLCanvasElement, degrees: number): HTMLCanvasElement {
  const rad = (degrees * Math.PI) / 180;
  const sin = Math.abs(Math.sin(rad));
  const cos = Math.abs(Math.cos(rad));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(source.width * cos + source.height * sin));
  canvas.height = Math.max(1, Math.round(source.width * sin + source.height * cos));
  const ctx = canvas.getContext('2d');
  if (!ctx) return source;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate(rad);
  ctx.drawImage(source, -source.width / 2, -source.height / 2);
  return canvas;
}

function rowVarianceScore(canvas: HTMLCanvasElement): number {
  const ctx = canvas.getContext('2d');
  if (!ctx) return 0;
  const { width, height } = canvas;
  const data = ctx.getImageData(0, 0, width, height).data;
  const stepX = Math.max(1, Math.floor(width / 240));
  const stepY = Math.max(1, Math.floor(height / 320));
  const rows: number[] = [];
  for (let y = 0; y < height; y += stepY) {
    let dark = 0;
    for (let x = 0; x < width; x += stepX) {
      const i = (y * width + x) * 4;
      if ((data[i] ?? 255) < 128) dark += 1;
    }
    rows.push(dark);
  }
  if (rows.length === 0) return 0;
  const mean = rows.reduce((sum, value) => sum + value, 0) / rows.length;
  return rows.reduce((sum, value) => sum + (value - mean) ** 2, 0);
}

/** Correct small scan skew using horizontal projection. Leaves the page unchanged when no better angle is found. */
export function deskewCanvas(source: HTMLCanvasElement): HTMLCanvasElement {
  const baseline = rowVarianceScore(source);
  let best = source;
  let bestScore = baseline;
  for (const angle of [-4, -2, 2, 4]) {
    const rotated = rotateCanvas(source, angle);
    const score = rowVarianceScore(rotated);
    if (score > bestScore * 1.04) {
      best = rotated;
      bestScore = score;
    }
  }
  return best;
}
