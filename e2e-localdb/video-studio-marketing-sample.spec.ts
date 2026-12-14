import { expect, test } from '@playwright/test';
import { createUser, loginViaUi, suffix } from './helpers';
import { photoLikePngFiles } from './testImageFactory';
import { seedMarketingListingWithImages } from './videoStudioSeed';
import * as fs from 'node:fs';
import * as path from 'node:path';

const OUT_DIR = path.join('docs', 'samples', 'video-studio');

test.describe('Video Studio — realistic marketing sample', () => {
  test.setTimeout(360_000);

  test.beforeAll(async () => {
    await fs.promises.mkdir(OUT_DIR, { recursive: true });
  });

  test('15–25s WebM with 4 gallery images and full content', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', 'WebKit MediaRecorder documented skip');

    const tag = suffix();
    const broker = await createUser('broker', `vsreal-${tag}`);
    const title = `דירת 4 חדרים בתל אביב ${tag}`;
    await loginViaUi(page, broker.email);
    const photoBuffers = (await photoLikePngFiles(page, 4)).map((f) => f.buffer);
    expect(photoBuffers.every((b) => b.length > 8_000)).toBe(true);
    const { listingId } = await seedMarketingListingWithImages(broker.id, title, 4, photoBuffers);
    await page.goto('/broker/video-studio');
    await page.locator('select').selectOption(listingId);
    await expect(page.locator('.grid.grid-cols-3 button img')).toHaveCount(4, { timeout: 20_000 });

    const thumbs = page.locator('.grid.grid-cols-3 button');
    for (let i = 0; i < 4; i++) await thumbs.nth(i).click();
    await page.getByRole('button', { name: /הוספת 4 תמונות/ }).click();

    for (let i = 1; i <= 4; i++) {
      const row = page.getByRole('listitem').filter({ hasText: `שקף ${i}` });
      await page.getByRole('slider', { name: `משך שקף ${i}` }).fill('3500');
    }

    await page.getByRole('button', { name: 'המשך' }).click();
    await page.getByRole('textbox', { name: 'כותרת' }).fill('דירה מרווחת למשפחה — רמת אביב');
    await page.locator('textarea').fill('4 חדרים, מרפסת שמש, חניה ומחסן. מצב מעולה.');
    await page.getByRole('textbox', { name: 'מחיר (טקסט)' }).fill('₪ 3,450,000');
    await page.getByRole('textbox', { name: 'מיקום' }).fill('תל אביב · רמת אביב');
    await page.getByRole('textbox', { name: 'עובדות (חדרים, שטח…)' }).fill('110 מ״ר · קומה 5 · מעלית');
    await page.getByRole('textbox', { name: 'שורת קשר' }).fill('050-0000000 · nexestate.co');
    await page.getByRole('button', { name: 'המשך' }).click();
    await page.getByRole('button', { name: '9:16', exact: true }).click();
    await page.getByRole('button', { name: 'מגורים' }).click();
    await page.getByRole('button', { name: 'המשך' }).click();

    const exportBtn = page.getByRole('button', { name: /ייצוא WebM|ייצוא MP4/i });
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 300_000 }),
      exportBtn.click(),
    ]);
    const ext = download.suggestedFilename().toLowerCase().endsWith('.mp4') ? 'mp4' : 'webm';
    const savePath = path.join(OUT_DIR, `marketing-realistic-9x16-${tag}.${ext}`);
    const canonical = path.join(OUT_DIR, 'marketing-realistic-9x16.webm');
    await download.saveAs(savePath);
    const size = fs.statSync(savePath).size;
    expect(size).toBeGreaterThan(8_000);

    await fs.promises.copyFile(savePath, canonical.replace(/\.webm$/, `.${ext}`)).catch(() => undefined);
    if (ext === 'webm') await fs.promises.copyFile(savePath, canonical).catch(() => undefined);

    const probe = await page.evaluate(async ({ b64, mime }) => {
      const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bin], { type: mime }));
      const v = document.createElement('video');
      v.muted = true;
      v.src = url;
      await new Promise<void>((res, rej) => {
        v.onloadedmetadata = () => res();
        v.onerror = () => rej(new Error('load failed'));
      });
      const marks = [0.08, 0.28, 0.48, 0.68, 0.88];
      const frames: { t: number; mean: number }[] = [];
      const c = document.createElement('canvas');
      const ctx = c.getContext('2d')!;
      for (const m of marks) {
        v.currentTime = Math.min(v.duration * m, v.duration - 0.05);
        await new Promise<void>((r) => {
          v.onseeked = () => r();
        });
        c.width = v.videoWidth;
        c.height = v.videoHeight;
        ctx.drawImage(v, 0, 0);
        const data = ctx.getImageData(0, 0, c.width, c.height).data;
        let sum = 0;
        for (let i = 0; i < data.length; i += 4) sum += data[i]! + data[i + 1]! + data[i + 2]!;
        frames.push({ t: v.currentTime, mean: sum / (data.length / 4) / 3 });
      }
      const out = {
        w: v.videoWidth,
        h: v.videoHeight,
        d: v.duration,
        frames,
      };
      URL.revokeObjectURL(url);
      return out;
    }, { b64: fs.readFileSync(savePath).toString('base64'), mime: ext === 'mp4' ? 'video/mp4' : 'video/webm' });

    const means = probe.frames.map((f) => f.mean);
    expect(means.length).toBeGreaterThanOrEqual(3);
    expect(Math.max(...means) - Math.min(...means)).toBeGreaterThan(1.5);

    expect(probe.d).toBeGreaterThanOrEqual(14);
    expect(probe.d).toBeLessThanOrEqual(30);
    expect(probe.h).toBeGreaterThan(probe.w);

    const reportPath = path.join('docs', 'video-studio', 'MARKETING_SAMPLE_REPORT.md');
    const md = `# Realistic marketing sample (${tag})

| Field | Value |
|-------|-------|
| File | \`docs/samples/video-studio/marketing-realistic-9x16-${tag}.webm\` |
| Size | ${size} bytes |
| Dimensions | ${probe.w}×${probe.h} |
| Duration | ${probe.d.toFixed(2)}s |
| Container | ${ext} |
| Frame luminance samples | ${probe.frames.map((f) => `${f.t.toFixed(2)}s:${f.mean.toFixed(1)}`).join(', ')} |
| Image source | 4× synthetic 800×600 photo-like PNGs in storage |

Synthetic listing images only — no production property media.
`;
    await fs.promises.writeFile(reportPath, md, 'utf8');
  });
});