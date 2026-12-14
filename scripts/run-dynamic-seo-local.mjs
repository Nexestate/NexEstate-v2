#!/usr/bin/env node
process.env.NEXESTATE_DYNAMIC_SEO_MODE = 'local';
await import('./generate-dynamic-public-html.mjs');