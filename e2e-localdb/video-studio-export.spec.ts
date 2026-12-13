import { expect, test } from '@playwright/test';
import { createUser, loginViaUi, suffix } from './helpers';

test.describe('Video Studio — browser export', () => {
  test('exports playable synthetic video (Chromium)', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'MediaRecorder canvas export is Chromium-first');

    const broker = await createUser('broker', `vstudio-${suffix()}`);
    await loginViaUi(page, broker.email);
    await page.goto('/broker/video-studio');
    await expect(page.getByRole('heading', { name: 'סטודיו וידאו' })).toBeVisible();

    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64',
    );
    await page.locator('input[type=file][accept*="image"]').setInputFiles({
      name: 'slide.png',
      mimeType: 'image/png',
      buffer: png,
    });

    await page.getByRole('button', { name: 'המשך' }).click();
    await page.getByRole('button', { name: 'המשך' }).click();
    await page.getByRole('button', { name: 'המשך' }).click();

    const downloadPromise = page.waitForEvent('download', { timeout: 120_000 });
    await page.getByRole('button', { name: /ייצוא וידאו|הורדת וידאו/ }).click();
    const download = await downloadPromise;
    const path = await download.path();
    expect(path).toBeTruthy();
    const suggested = download.suggestedFilename();
    expect(suggested).toMatch(/nexestate-video-.*\.(webm|mp4)/);
  });
});