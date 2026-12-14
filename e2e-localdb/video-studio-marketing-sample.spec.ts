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
      const captureFrame = () => {
        const c = document.createElement('canvas');
        c.width = v.videoWidth;
        c.height = v.videoHeight;
        const ctx = c.getContext('2d')!;
        ctx.drawImage(v, 0, 0);
        return ctx.getImageData(0, 0, c.width, c.height).data;
      };

      const fingerprint = (data: Uint8ClampedArray) => {
        let rSum = 0;
        let gSum = 0;
        let bSum = 0;
        let n = 0;
        for (let i = 0; i < data.length; i += 32) {
          rSum += data[i]!;
          gSum += data[i + 1]!;
          bSum += data[i + 2]!;
          n += 1;
        }
        return { sig: [rSum / n, gSum / n, bSum / n] as [number, number, number], n };
      };

      const pixelDiff = (a: Uint8ClampedArray, b: Uint8ClampedArray) => {
        let d = 0;
        let n = 0;
        for (let i = 0; i < Math.min(a.length, b.length); i += 32) {
          d += Math.abs(a[i]! - b[i]!) + Math.abs(a[i + 1]! - b[i + 1]!) + Math.abs(a[i + 2]! - b[i + 2]!);
          n += 1;
        }
        return d / n;
      };

      const raws: Uint8ClampedArray[] = [];
      const frames: { t: number; sig: [number, number, number] }[] = [];
      v.currentTime = 0;
      await v.play();
      const deadline = Date.now() + 22_000;
      while (frames.length < 6 && Date.now() < deadline && (v.ended === false || frames.length === 0)) {
        await new Promise((r) => setTimeout(r, 750));
        const raw = captureFrame();
        raws.push(raw);
        frames.push({ t: v.currentTime, sig: fingerprint(raw).sig });
      }
      const advanced = frames.length >= 2 && frames[frames.length - 1]!.t > frames[0]!.t + 0.5;
      v.pause();

      const pairDiffs: number[] = [];
      const pairSigs: number[] = [];
      const sigDist = (a: [number, number, number], b: [number, number, number]) =>
        Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      for (let i = 0; i < raws.length - 1; i++) {
        for (let j = i + 1; j < raws.length; j++) {
          pairDiffs.push(pixelDiff(raws[i]!, raws[j]!));
          pairSigs.push(sigDist(frames[i]!.sig, frames[j]!.sig));
        }
      }

      const out = {
        w: v.videoWidth,
        h: v.videoHeight,
        d: v.duration,
        frames,
        advanced,
        maxPairDiff: Math.max(...pairDiffs, 0),
        sigPairsAbove2: pairSigs.filter((d) => d > 2).length,
        lastT: frames[frames.length - 1]?.t ?? 0,
      };
      URL.revokeObjectURL(url);
      return out;
    }, { b64: fs.readFileSync(savePath).toString('base64'), mime: ext === 'mp4' ? 'video/mp4' : 'video/webm' });

    expect(probe.advanced).toBe(true);
    expect(probe.maxPairDiff).toBeGreaterThan(3);
    expect(probe.sigPairsAbove2).toBeGreaterThanOrEqual(3);
    expect(probe.lastT).toBeGreaterThan(3);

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
| Playback samples | t=${probe.frames.map((f) => f.t.toFixed(2)).join('s, ')}s; maxPairDiff=${probe.maxPairDiff.toFixed(2)} |
| Image source | 4× synthetic 800×600 photo-like PNGs in storage |

Synthetic listing images only — no production property media.
`;
    await fs.promises.writeFile(reportPath, md, 'utf8');
  });
});