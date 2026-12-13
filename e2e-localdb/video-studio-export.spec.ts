import { expect, test } from '@playwright/test';
import { loginViaUi, createUser, suffix, pngBuffer } from './helpers';
import * as fs from 'node:fs';
import * as path from 'node:path';

const OUT_DIR = path.join('docs', 'samples', 'video-studio');

test.describe('Video Studio — synthetic export', () => {
  test.setTimeout(300_000);

  test('UI export — WebM 9:16 with playback probe', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', 'Windows WebKit: MediaRecorder VP9 unstable — documented limitation');

    const tag = suffix();
    const broker = await createUser('broker', `vs-${tag}`);
    await fs.promises.mkdir(OUT_DIR, { recursive: true });

    await loginViaUi(page, broker.email);
    await page.goto('/broker/video-studio');
    await expect(page.getByText('מקור ותמונות', { exact: false }).first()).toBeVisible({ timeout: 25_000 });

    await page.locator('#vs-extra-images').setInputFiles({
      name: 'slide.png',
      mimeType: 'image/png',
      buffer: pngBuffer(),
    });
    await expect(page.getByText('שקף 1')).toBeVisible();
    await page.getByRole('button', { name: 'המשך' }).click();
    await page.getByRole('textbox', { name: 'כותרת' }).fill('וידאו בדיקה 9:16');
    await page.getByRole('button', { name: 'המשך' }).click();
    await page.getByRole('button', { name: '9:16' }).click();
    await page.getByRole('button', { name: 'המשך' }).click();
    const exportBtn = page.getByRole('button', { name: /ייצוא WebM/i });
    await expect(exportBtn).toBeVisible();

    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 180_000 }),
      exportBtn.click(),
    ]);
    const fileName = download.suggestedFilename();
    expect(fileName).toMatch(/\.webm$/i);
    const savePath = path.join(OUT_DIR, `synthetic-9x16-${tag}.webm`);
    await download.saveAs(savePath);
    const stat = fs.statSync(savePath);
    expect(stat.size).toBeGreaterThan(2000);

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
      await v.play();
      const t0 = v.currentTime;
      await new Promise((r) => setTimeout(r, 700));
      const out = { w: v.videoWidth, h: v.videoHeight, d: v.duration, advanced: v.currentTime > t0 };
      URL.revokeObjectURL(url);
      return out;
    }, fs.readFileSync(savePath).toString('base64'));

    expect(probe.h).toBeGreaterThan(probe.w);
    expect(probe.d).toBeGreaterThan(1);
    expect(probe.advanced).toBe(true);
    await page.screenshot({ path: path.join(OUT_DIR, `export-ui-${tag}.png`), fullPage: true });
  });
});