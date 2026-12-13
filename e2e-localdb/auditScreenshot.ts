import { mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { Page } from '@playwright/test';

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

/** Retry screenshot writes to survive transient Windows file locks (AV, git, IDE). */
export async function writeAuditScreenshot(page: Page, filePath: string, fullPage: boolean) {
  const dir = dirname(filePath);
  mkdirSync(dir, { recursive: true });
  const base = filePath.split(/[/\\]/).pop() ?? 'shot.png';
  const tmp = join(dir, `.${base}.tmp`);

  let lastErr: unknown;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      await page.screenshot({ path: tmp, fullPage });
      try {
        unlinkSync(filePath);
      } catch {
        /* target may not exist */
      }
      try {
        renameSync(tmp, filePath);
      } catch {
        const buf = readFileSync(tmp);
        writeFileSync(filePath, buf);
        try {
          unlinkSync(tmp);
        } catch {
          /* ignore */
        }
      }
      return;
    } catch (err) {
      lastErr = err;
      await sleep(80 * (attempt + 1));
    }
  }
  throw lastErr;
}