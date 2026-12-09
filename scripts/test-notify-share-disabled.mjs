#!/usr/bin/env node
/**
 * NOTIFY_SHARE_DISABLED=true → HTTP 503 (PR #35 hardened index required).
 * Prereq: stop other edge servers; sync PR #35 notify-share; then:
 *   PowerShell: $env:NOTIFY_SHARE_DISABLED='true'; npx supabase functions serve notify-share
 */
import { LOCAL_ANON_KEY, LOCAL_API_URL } from './integration-env.mjs';

const url = `${LOCAL_API_URL}/functions/v1/notify-share`;

async function main() {
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: LOCAL_ANON_KEY,
      Authorization: `Bearer ${LOCAL_ANON_KEY}`,
    },
    body: JSON.stringify({}),
  });
  const body = await res.text();
  const pass = res.status === 503;
  console.log(JSON.stringify({ test: 'NOTIFY_SHARE_DISABLED', status: res.status, pass, body: body.slice(0, 120) }, null, 2));
  process.exitCode = pass ? 0 : 1;
}

main();