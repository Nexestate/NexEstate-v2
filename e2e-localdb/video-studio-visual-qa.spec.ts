import { expect, test } from '@playwright/test';
import { createUser, loginViaUi, pngBuffer, suffix } from './helpers';
import { evidencePath } from './evidence';
import { join } from 'node:path';

const WIDTHS = [320, 390, 1280];

for (const width of WIDTHS) {
  test(`Video Studio visual @ ${width}px`, async ({ page }) => {
    const tag = suffix();
    const broker = await createUser('broker', `vsviz-${tag}`);
    await loginViaUi(page, broker.email);
    await page.setViewportSize({ width, height: width < 500 ? 844 : 900 });
    await page.goto('/broker/video-studio');
    await expect(page.getByText('מקור ותמונות').first()).toBeVisible({ timeout: 25_000 });
    await page.locator('#vs-extra-images').setInputFiles({
      name: 'slide.png',
      mimeType: 'image/png',
      buffer: pngBuffer(),
    });
    await page.screenshot({
      path: join(process.cwd(), evidencePath('video-studio', `studio-step0-${width}.png`)),
      fullPage: true,
    });
    await page.getByRole('button', { name: 'המשך' }).click();
    await page.getByRole('textbox', { name: 'כותרת' }).fill(`בדיקה חזותית ${tag}`);
    await page.getByRole('button', { name: 'המשך' }).click();
    await page.getByRole('button', { name: '9:16', exact: true }).click();
    await page.getByRole('button', { name: 'המשך' }).click();
    await expect(page.getByRole('button', { name: /ייצוא (WebM|MP4)/i })).toBeVisible();
    await page.screenshot({
      path: join(process.cwd(), evidencePath('video-studio', `studio-export-${width}.png`)),
      fullPage: true,
    });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
    expect(overflow).toBe(false);
  });
}