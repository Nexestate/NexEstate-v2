#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ttf = join(root, 'supabase/functions/_shared/fonts/NotoSansHebrew-Regular.ttf');
const out = join(root, 'supabase/functions/_shared/hebrew-font-b64.ts');
const b64 = readFileSync(ttf).toString('base64');
writeFileSync(
  out,
  `// Auto-generated from NotoSansHebrew-Regular.ttf (OFL).\nexport const HEBREW_FONT_B64 = ${JSON.stringify(b64)};\n`,
);
console.log('Wrote', out);