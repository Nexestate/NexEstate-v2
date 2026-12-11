import base from './playwright.localdb.config';

export default {
  ...base,
  testIgnore: undefined,
  testMatch: /marketing-wizard-novideo\.spec\.ts/,
  use: {
    ...base.use,
  },
  webServer: {
    ...base.webServer,
    env: {
      ...(base.webServer as { env: Record<string, string> }).env,
      VITE_ENABLE_MARKETING_VIDEO: 'false',
      VITE_ENABLE_PROPERTY_REELS: 'false',
    },
  },
};