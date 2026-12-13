import { templateById } from './templates';
import type { VideoStudioContent, VideoStudioProject } from './types';
import { ASPECT_DIMENSIONS } from './types';

function drawRoundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

async function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image_load_failed'));
    img.src = url;
  });
}

function drawTextBlock(
  ctx: CanvasRenderingContext2D,
  content: VideoStudioContent,
  tpl: ReturnType<typeof templateById>,
  width: number,
  height: number,
) {
  const pad = Math.round(width * 0.06);
  const blockH = Math.round(height * 0.38);
  ctx.fillStyle = tpl.overlay;
  ctx.fillRect(0, height - blockH, width, blockH);

  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillStyle = tpl.titleColor;
  ctx.font = `bold ${Math.round(width * 0.055)}px Heebo, Arial, sans-serif`;
  ctx.fillText(content.title.slice(0, 48), width - pad, height - blockH + pad, width - pad * 2);

  ctx.fillStyle = tpl.bodyColor;
  ctx.font = `${Math.round(width * 0.032)}px Heebo, Arial, sans-serif`;
  const y2 = height - blockH + pad + Math.round(width * 0.08);
  ctx.fillText(content.locationLabel.slice(0, 60), width - pad, y2, width - pad * 2);
  ctx.fillText(content.priceLabel.slice(0, 40), width - pad, y2 + Math.round(width * 0.05), width - pad * 2);

  ctx.fillStyle = tpl.accent;
  ctx.font = `600 ${Math.round(width * 0.028)}px Heebo, Arial, sans-serif`;
  ctx.fillText(content.brokerName.slice(0, 40), width - pad, height - pad - Math.round(width * 0.06), width - pad * 2);
  ctx.fillStyle = tpl.bodyColor;
  ctx.fillText(content.contactLine.slice(0, 50), width - pad, height - pad - Math.round(width * 0.03), width - pad * 2);
}

export async function renderSlideToCanvas(
  canvas: HTMLCanvasElement,
  project: VideoStudioProject,
  slideIndex: number,
  content: VideoStudioContent,
): Promise<void> {
  const { width, height } = ASPECT_DIMENSIONS[project.aspect];
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas_context');

  const tpl = templateById(project.template);
  ctx.fillStyle = tpl.background;
  ctx.fillRect(0, 0, width, height);

  const slide = project.slides[slideIndex];
  if (slide?.imageUrl) {
    try {
      const img = await loadImage(slide.imageUrl);
      const scale = Math.max(width / img.width, height / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      const dx = (width - dw) / 2;
      const dy = (height - dh) / 2;
      ctx.drawImage(img, dx, dy, dw, dh);
    } catch {
      ctx.fillStyle = '#334155';
      ctx.fillRect(0, 0, width, height * 0.62);
    }
  }

  drawTextBlock(ctx, content, tpl, width, height);

  if (content.brokerLogoUrl) {
    try {
      const logo = await loadImage(content.brokerLogoUrl);
      const lw = Math.round(width * 0.16);
      const lh = Math.round(lw * 0.55);
      const lx = pad(width);
      const ly = pad(width);
      ctx.save();
      drawRoundedRect(ctx, lx, ly, lw, lh, 12);
      ctx.clip();
      ctx.drawImage(logo, lx, ly, lw, lh);
      ctx.restore();
    } catch {
      /* optional logo */
    }
  }
}

function pad(w: number) {
  return Math.round(w * 0.05);
}