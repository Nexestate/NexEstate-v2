#!/usr/bin/env node
/** Lightweight container sniff — no secrets. Reads ftyp / EBML headers only. */
import { readFileSync } from 'node:fs';

const file = process.argv[2];
if (!file) {
  console.error('Usage: node scripts/inspect-media-container.mjs <path>');
  process.exit(1);
}
const buf = readFileSync(file);
const head = buf.subarray(0, Math.min(buf.length, 64));
const ascii = (b) => String.fromCharCode(...b.filter((x) => x >= 32 && x < 127));

if (head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3) {
  console.log(JSON.stringify({ container: 'webm/matroska', note: 'Use ffprobe for codec if installed' }, null, 2));
  process.exit(0);
}
const ftyp = buf.indexOf('ftyp');
if (ftyp >= 0 && ftyp >= 4 && ftyp <= 8) {
  const brand = ascii(buf.subarray(ftyp + 4, ftyp + 8));
  let codecHint = 'unknown';
  const avc = buf.indexOf(Buffer.from('avc1'));
  const hvc = buf.indexOf(Buffer.from('hvc1'));
  const vp09 = buf.indexOf(Buffer.from('vp09'));
  const mp4a = buf.indexOf('mp4a');
  if (avc >= 0) codecHint = 'likely H.264 (avc1)';
  else if (hvc >= 0) codecHint = 'likely HEVC (hvc1)';
  if (mp4a >= 0) codecHint += ' + AAC (mp4a)';
  console.log(JSON.stringify({ container: 'iso/mp4', brand, codecHint, size: buf.length }, null, 2));
  process.exit(0);
}
console.log(JSON.stringify({ container: 'unknown', size: buf.length, headHex: head.subarray(0, 16).toString('hex') }, null, 2));