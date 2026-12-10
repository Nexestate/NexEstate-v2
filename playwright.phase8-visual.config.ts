import base from './playwright.localdb.config';

const VIEWPORTS = [320, 360, 390, 430, 768, 1024, 1440] as const;

export default {
  ...base,
  testDir: 'e2e-localdb',
  testMatch: 'phase8-visual-core.spec.ts',
  projects: [
    { name: 'chromium', use: { ...base.use, browserName: 'chromium' } },
    { name: 'webkit', use: { ...base.use, browserName: 'webkit' } },
  ],
  use: {
    ...base.use,
    viewport: { width: 390, height: 844 },
  },
  metadata: { phase8Viewports: VIEWPORTS },
};