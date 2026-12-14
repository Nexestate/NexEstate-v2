import { existsSync, mkdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { Page } from '@playwright/test';

function assertPngPath(filePath: string) {
  if (!filePath || typeof filePath !== 'string') {
    throw new Error('audit_screenshot: invalid path');
  }
  if (!/\.png$/i.test(filePath)) {
    throw new Error(`audit_screenshot: path must end with .png (${filePath})`);
  }
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

/** Retry screenshot writes to survive transient Windows file locks (AV, git, IDE). */
export async function writeAuditScreenshot(page: Page, filePath: string, fullPage: boolean) {
  assertPngPath(filePath);
  const dir = dirname(filePath);
  mkdirSync(dir, { recursive: true });
  const base = filePath.split(/[/\\]/).pop() ?? 'shot.png';
  const tmp = join(dir, `.${base}.tmp`);

  let lastErr: unknown;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      await page.screenshot({ path: tmp, fullPage, type: 'png' });
      if (!existsSync(tmp) || statSync(tmp).size < 32) {
        throw new Error('audit_screenshot: empty or missing PNG buffer');
      }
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