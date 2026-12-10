import base from './playwright.localdb.config';

export default {
  ...base,
  testMatch: 'marketing-wizard-video-playback.spec.ts',
  projects: [
    { name: 'chromium', use: { ...base.use, browserName: 'chromium' } },
    { name: 'webkit', use: { ...base.use, browserName: 'webkit' } },
  ],
};