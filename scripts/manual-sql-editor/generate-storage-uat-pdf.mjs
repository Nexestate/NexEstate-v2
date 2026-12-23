#!/usr/bin/env node
/** Writes a tiny valid PDF for Storage UAT. Not a real lease. */
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
const outDir = join(dir, '..', '..', 'docs', 'owner-activation-pack');
mkdirSync(outDir, { recursive: true });

const content = `BT /F1 12 Tf 50 750 Td (NexEstate Storage UAT) Tj 0 -20 Td (Synthetic document - not a real lease.) Tj 0 -20 Td (Safe to upload, download, then delete.) Tj ET`;
const objects = [];
objects.push('1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n');
objects.push('2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n');
objects.push('3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n');
objects.push(`4 0 obj << /Length ${content.length} >> stream\n${content}\nendstream endobj\n`);
objects.push('5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n');

let body = '%PDF-1.4\n';
const offsets = [0];
for (const obj of objects) {
  offsets.push(Buffer.byteLength(body, 'utf8'));
  body += obj;
}
const xrefStart = Buffer.byteLength(body, 'utf8');
body += `xref\n0 ${objects.length + 1}\n`;
body += '0000000000 65535 f \n';
for (let i = 1; i <= objects.length; i += 1) {
  body += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
}
body += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;

const fileName = 'חוזה-בדיקת-אחסון-סינתטי.pdf';
const outPath = join(outDir, fileName);
writeFileSync(outPath, body, 'utf8');
console.log(outPath);
