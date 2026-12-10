import base from './playwright.localdb.config';

const OUT = 'docs/screenshots/phase10/matrix';

export default {
  ...base,
  testDir: 'e2e-localdb',
  testMatch: 'phase10-wizard-visual-matrix.spec.ts',
  fullyParallel: false,
  workers: 1,
  projects: [
    {
      name: 'chromium-desktop-light',
      use: {
        ...base.use,
        browserName: 'chromium',
        viewport: { width: 1280, height: 900 },
        colorScheme: 'light',
      },
      metadata: { outDir: OUT, tag: 'chromium-desktop-light' },
    },
    {
      name: 'chromium-desktop-dark',
      use: {
        ...base.use,
        browserName: 'chromium',
        viewport: { width: 1280, height: 900 },
        colorScheme: 'dark',
      },
      metadata: { outDir: OUT, tag: 'chromium-desktop-dark' },
    },
    {
      name: 'chromium-mobile-light',
      use: {
        ...base.use,
        browserName: 'chromium',
        viewport: { width: 390, height: 844 },
        colorScheme: 'light',
        isMobile: true,
        hasTouch: true,
      },
      metadata: { outDir: OUT, tag: 'chromium-mobile-light' },
    },
    {
      name: 'webkit-mobile-dark',
      use: {
        ...base.use,
        browserName: 'webkit',
        viewport: { width: 390, height: 844 },
        colorScheme: 'dark',
        isMobile: true,
        hasTouch: true,
      },
      metadata: { outDir: OUT, tag: 'webkit-mobile-dark' },
    },
    {
      name: 'chromium-mobile-dark',
      use: {
        ...base.use,
        browserName: 'chromium',
        viewport: { width: 390, height: 844 },
        colorScheme: 'dark',
        isMobile: true,
        hasTouch: true,
      },
      metadata: { outDir: OUT, tag: 'chromium-mobile-dark' },
    },
    {
      name: 'webkit-desktop-dark',
      use: {
        ...base.use,
        browserName: 'webkit',
        viewport: { width: 1280, height: 900 },
        colorScheme: 'dark',
      },
      metadata: { outDir: OUT, tag: 'webkit-desktop-dark' },
    },
    {
      name: 'webkit-desktop-light',
      use: {
        ...base.use,
        browserName: 'webkit',
        viewport: { width: 1280, height: 900 },
        colorScheme: 'light',
      },
      metadata: { outDir: OUT, tag: 'webkit-desktop-light' },
    },
  ],
};