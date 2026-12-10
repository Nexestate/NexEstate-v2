#!/usr/bin/env node
import { readFileSync, existsSync } from 'node:fs';
import { resolveProdAnonJwt } from './lib/resolve-prod-anon-jwt.mjs';

const jwt = resolveProdAnonJwt();
let pub = process.env.VITE_SUPABASE_ANON_KEY || '';
if (!pub && existsSync('.env.local')) {
  for (const line of readFileSync('.env.local', 'utf8').split(/\r?\n/)) {
    const m = line.match(/^VITE_SUPABASE_ANON_KEY=(.+)$/);
    if (m) pub = m[1].trim().replace(/^"|"$/g, '');
  }
}
const url = 'https://ynpdtbgmbunntckqmcaf.supabase.co/rest/v1/properties?select=id&limit=1';
const combos = [
  ['jwt+jwt', jwt, jwt],
  ['pub+pub', pub, pub],
  ['pub+jwt', pub, jwt],
];
for (const [label, apikey, auth] of combos) {
  if (!apikey) {
    console.log(label, 'skip');
    continue;
  }
  const r = await fetch(url, { headers: { apikey, Authorization: `Bearer ${auth}` } });
  console.log(label, r.status);
}