import type { Page } from '@playwright/test';

const ROOM_LABELS = ['סלון מואר', 'מטבח מעוצב', 'חדר שינה', 'מרפסת נוף'];

/** Synthetic photo-like PNGs (800×600) — no production media. */
export async function photoLikePngFiles(page: Page, count = 4): Promise<{ name: string; mimeType: string; buffer: Buffer }[]> {
  const payloads = await page.evaluate(
    ({ labels }) => {
      const out: { name: string; mimeType: string; b64: string }[] = [];
      labels.forEach((label: string, i: number) => {
        const c = document.createElement('canvas');
        c.width = 800;
        c.height = 600;
        const ctx = c.getContext('2d')!;
        const g = ctx.createLinearGradient(0, 0, 800, 600);
        g.addColorStop(0, `hsl(${200 + i * 18}, 45%, ${28 + i * 4}%)`);
        g.addColorStop(1, `hsl(${220 + i * 12}, 35%, 18%)`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 800, 600);
        for (let n = 0; n < 1200; n++) {
          ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.08})`;
          ctx.fillRect(Math.random() * 800, Math.random() * 600, 2, 2);
        }
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.font = 'bold 42px Arial';
        ctx.textAlign = 'center';
        ctx.direction = 'rtl';
        ctx.fillText(label, 400, 300);
        const data = c.toDataURL('image/png');
        out.push({ name: `room-${i + 1}.png`, mimeType: 'image/png', b64: data.split(',')[1]! });
      });
      return out;
    },
    { labels: ROOM_LABELS.slice(0, count) },
  );
  return payloads.map((p) => ({
    name: p.name,
    mimeType: p.mimeType,
    buffer: Buffer.from(p.b64, 'base64'),
  }));
}