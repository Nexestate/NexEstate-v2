#!/usr/bin/env node
/**
 * HTTP check only — assumes PR #35 notify-share + NOTIFY_SHARE_DISABLED=true already running.
 */
import { LOCAL_ANON_KEY, LOCAL_API_URL } from './integration-env.mjs';

const url = `${LOCAL_API_URL}/functions/v1/notify-share`;

export async function runNotifyShareDisabledTest() {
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
  const disabledPayload =
    body.includes('temporarily disabled') || body.includes('Share notifications') || body.includes('disabled');
  return {
    test: 'NOTIFY_SHARE_DISABLED',
    status: res.status,
    pass,
    disabledPayload,
    body: body.slice(0, 200),
  };
}

const result = await runNotifyShareDisabledTest();
if (process.argv[1]?.includes('test-notify-share-disabled')) {
  console.log(JSON.stringify(result, null, 2));
  process.exitCode = result.pass ? 0 : 1;
}