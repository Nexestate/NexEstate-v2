import { expect, test, type Page } from '@playwright/test';
import { loginViaUi, createUser, suffix, pngBuffer } from './helpers';
import * as fs from 'node:fs';
import * as path from 'node:path';

const OUT_DIR = path.join('docs', 'samples', 'video-studio');

type Aspect = '9:16' | '1:1' | '16:9';

async function runUiExport(page: Page, aspect: Aspect, tag: string) {
  const broker = await createUser('broker', `vs-${aspect.replace(':', '')}-${tag}`);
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
  await page.getByRole('textbox', { name: 'כותרת' }).fill(`וידאו בדיקה ${aspect}`);
  await page.getByRole('button', { name: 'המשך' }).click();
  await page.getByRole('button', { name: aspect, exact: true }).click();
  await page.getByRole('button', { name: 'המשך' }).click();
  const exportBtn = page.getByRole('button', { name: /ייצוא (WebM|MP4)/i });
  await expect(exportBtn).toBeVisible();

  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 180_000 }),
    exportBtn.click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/\.(webm|mp4)$/i);
  const label = aspect.replace(':', 'x');
  const ext = download.suggestedFilename().toLowerCase().endsWith('.mp4') ? 'mp4' : 'webm';
  const savePath = path.join(OUT_DIR, `synthetic-${label}-${tag}.${ext}`);
  await download.saveAs(savePath);
  expect(fs.statSync(savePath).size).toBeGreaterThan(2000);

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

  expect(probe.d).toBeGreaterThan(1);
  expect(probe.advanced).toBe(true);
  if (aspect === '9:16') expect(probe.h).toBeGreaterThan(probe.w);
  if (aspect === '16:9') expect(probe.w).toBeGreaterThan(probe.h);
  if (aspect === '1:1') expect(Math.abs(probe.w - probe.h)).toBeLessThanOrEqual(4);

  await page.screenshot({ path: path.join(OUT_DIR, `export-ui-${label}-${tag}.png`), fullPage: true });
  return { savePath, probe };
}

const ASPECTS: Aspect[] = ['9:16', '1:1', '16:9'];

test.describe('Video Studio — synthetic export', () => {
  test.setTimeout(300_000);

  test.beforeAll(async () => {
    await fs.promises.mkdir(OUT_DIR, { recursive: true });
  });

  for (const aspect of ASPECTS) {
    test(`UI export — WebM ${aspect} with playback probe`, async ({ page, browserName }) => {
      test.skip(browserName === 'webkit', 'Windows WebKit: MediaRecorder VP9 unstable — documented limitation');
      await runUiExport(page, aspect, suffix());
    });
  }
});