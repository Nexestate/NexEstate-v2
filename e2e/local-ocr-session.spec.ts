import { readFileSync, writeFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';

/**
 * Owner machine only: runs the OCR module several times inside ONE page (shared worker + page cache),
 * including an enhanced read and a read cancelled mid-way, to detect cross-scan contamination.
 * Needs a Vite dev server (LEASE_DEV_URL) so the module can be imported directly.
 */
const LOCAL_PDF = process.env.LOCAL_COMMERCIAL_PDF?.trim();
const DEV_URL = process.env.LEASE_DEV_URL?.trim();
const OUT_PREFIX = process.env.LEASE_SESSION_OUT_PREFIX?.trim();

type Step = { name: string; enhanced?: boolean; abortAfterMs?: number; bypassCache?: boolean };

const STEPS: Step[] = [
  { name: 'normal-1' },
  { name: 'normal-2-cached' },
  { name: 'enhanced' },
  { name: 'cancelled', abortAfterMs: 12_000 },
  { name: 'normal-after-cancel' },
  { name: 'fresh-bypass', bypassCache: true },
];

test.describe('Local OCR session contamination (owner machine only)', () => {
  test.skip(!LOCAL_PDF || !DEV_URL || !OUT_PREFIX, 'Set LOCAL_COMMERCIAL_PDF, LEASE_DEV_URL, LEASE_SESSION_OUT_PREFIX');

  test('repeated reads in one session', async ({ page }) => {
    test.setTimeout(40 * 60_000);
    await page.goto(DEV_URL!);
    const b64 = readFileSync(LOCAL_PDF!).toString('base64');
    const summary: unknown[] = [];
    const only = process.env.LEASE_SESSION_STEPS?.split(',').map((s) => s.trim());
    for (const step of STEPS.filter((s) => !only || only.includes(s.name))) {
      const result = await page.evaluate(
        async ({ b64, step }) => {
          type Mod = typeof import('../src/lib/aiLease/extractLeaseDocument');
          const mod = (await window.eval('import("/src/lib/aiLease/extractLeaseDocument.ts")')) as Mod;
          const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
          const file = new File([bytes], 'lease.pdf', { type: 'application/pdf' });
          const ctrl = new AbortController();
          if (step.abortAfterMs) setTimeout(() => ctrl.abort(), step.abortAfterMs);
          const started = performance.now();
          try {
            const out = await mod.extractLeaseDocumentLocally(file, {
              signal: ctrl.signal,
              enhanced: step.enhanced,
              contentHash: 'session-test',
              bypassCache: step.bypassCache,
            } as Parameters<typeof mod.extractLeaseDocumentLocally>[1]);
            return { ok: true, text: out.text, timingsMs: out.timingsMs, wallMs: performance.now() - started };
          } catch (e) {
            return { ok: false, error: String(e), text: '', wallMs: performance.now() - started };
          }
        },
        { b64, step },
      );
      writeFileSync(`${OUT_PREFIX}-${step.name}.txt`, result.text, 'utf8');
      summary.push({ step: step.name, ok: result.ok, len: result.text.length, wallMs: Math.round(result.wallMs), timingsMs: result.timingsMs, error: result.error });
    }
    writeFileSync(`${OUT_PREFIX}-summary.json`, JSON.stringify(summary, null, 2));
    expect(summary.length).toBeGreaterThan(0);
  });
});
