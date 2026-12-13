import { expect, test } from '@playwright/test';
import { createUser, loginViaUi, pngBuffer, suffix } from './helpers';
const SESSION_DRAFT_KEY = 'nexestate-video-studio-draft-v2';

test.describe('Video Studio — session lifecycle', () => {
  test('session draft restores text fields after reload', async ({ page }) => {
    const tag = suffix();
    const broker = await createUser('broker', `vsdraft-${tag}`);
    const uniqueTitle = `כותרת שמורה ${tag}`;

    await loginViaUi(page, broker.email);
    await page.goto('/broker/video-studio');
    await expect(page.getByText('מקור ותמונות').first()).toBeVisible({ timeout: 25_000 });

    await page.locator('#vs-extra-images').setInputFiles({
      name: 'slide.png',
      mimeType: 'image/png',
      buffer: pngBuffer(),
    });
    await expect(page.getByText('שקף 1')).toBeVisible();
    await page.getByRole('button', { name: 'המשך' }).click();
    await page.getByRole('textbox', { name: 'כותרת' }).fill(uniqueTitle);
    await page.reload();
    await page.locator('#vs-extra-images').setInputFiles({
      name: 'slide2.png',
      mimeType: 'image/png',
      buffer: pngBuffer(),
    });
    await page.getByRole('button', { name: 'המשך' }).click();
    await expect(page.getByRole('textbox', { name: 'כותרת' })).toHaveValue(uniqueTitle);

    const raw = await page.evaluate((key) => sessionStorage.getItem(key), SESSION_DRAFT_KEY);
    expect(raw).toContain(uniqueTitle);
  });

  test('export cancellation aborts without download', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', 'WebKit MediaRecorder unstable on Windows');

    const tag = suffix();
    const broker = await createUser('broker', `vscancel-${tag}`);
    await loginViaUi(page, broker.email);
    await page.goto('/broker/video-studio');
    await page.locator('#vs-extra-images').setInputFiles({
      name: 'slide.png',
      mimeType: 'image/png',
      buffer: pngBuffer(),
    });
    await expect(page.getByText('שקף 1')).toBeVisible();
    await page.getByRole('button', { name: 'המשך' }).click();
    await page.getByRole('button', { name: 'המשך' }).click();
    await page.getByRole('button', { name: 'המשך' }).click();

    const exportBtn = page.getByRole('button', { name: /ייצוא (WebM|MP4)/i });
    let downloadSeen = false;
    page.on('download', () => {
      downloadSeen = true;
    });
    await exportBtn.click();
    await page.getByRole('button', { name: 'ביטול ייצוא' }).click({ timeout: 15_000 });
    await expect(page.getByRole('button', { name: /ייצוא (WebM|MP4)/i })).toBeEnabled({ timeout: 10_000 });
    expect(downloadSeen).toBe(false);
  });

  test('export surfaces error when MediaRecorder fails', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', 'WebKit MediaRecorder unstable on Windows');

    await page.addInitScript(() => {
      const Native = window.MediaRecorder;
      window.MediaRecorder = class extends Native {
        constructor(stream: MediaStream, options?: MediaRecorderOptions) {
          super(stream, options);
        }
        start() {
          throw new Error('recorder_error');
        }
      } as typeof MediaRecorder;
    });

    const tag = suffix();
    const broker = await createUser('broker', `vsfail-${tag}`);
    await loginViaUi(page, broker.email);
    await page.goto('/broker/video-studio');
    await page.locator('#vs-extra-images').setInputFiles({
      name: 'slide.png',
      mimeType: 'image/png',
      buffer: pngBuffer(),
    });
    await page.getByRole('button', { name: 'המשך' }).click();
    await page.getByRole('button', { name: 'המשך' }).click();
    await page.getByRole('button', { name: 'המשך' }).click();
    await page.getByRole('button', { name: /ייצוא (WebM|MP4)/i }).click();
    await expect(page.locator('p.text-destructive', { hasText: 'recorder_error' })).toBeVisible({ timeout: 15_000 });
  });
});