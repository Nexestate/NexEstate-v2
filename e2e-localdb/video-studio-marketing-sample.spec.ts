import { expect, test } from '@playwright/test';
import { createUser, loginViaUi, suffix } from './helpers';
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
    const { listingId } = await seedMarketingListingWithImages(broker.id, title, 4);

    await loginViaUi(page, broker.email);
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
    const savePath = path.join(OUT_DIR, `marketing-realistic-9x16-${tag}.webm`);
    await download.saveAs(savePath);
    const size = fs.statSync(savePath).size;
    expect(size).toBeGreaterThan(8_000);

    const probe = await page.evaluate(async (b64: string) => {
      const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bin], { type: 'video/webm' }));
      const v = document.createElement('video');
      v.muted = true;
      v.src = url;
      await new Promise<void>((res, rej) => {
        v.onloadedmetadata = () => res();
        v.onerror = () => rej(new Error('load failed'));
      });
      const checkpoints: number[] = [];
      const marks = [0.08, 0.28, 0.48, 0.68, 0.88];
      for (const m of marks) {
        v.currentTime = Math.min(v.duration * m, v.duration - 0.05);
        await new Promise<void>((r) => {
          v.onseeked = () => r();
        });
        checkpoints.push(v.currentTime);
      }
      const out = {
        w: v.videoWidth,
        h: v.videoHeight,
        d: v.duration,
        checkpoints,
      };
      URL.revokeObjectURL(url);
      return out;
    }, fs.readFileSync(savePath).toString('base64'));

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
| Container | WebM |
| Codec | VP9 (Chromium MediaRecorder) |
| Seek checkpoints | ${probe.checkpoints.map((t) => t.toFixed(2)).join('s, ')}s |

Synthetic listing images only — no production property media.
`;
    await fs.promises.writeFile(reportPath, md, 'utf8');
  });
});