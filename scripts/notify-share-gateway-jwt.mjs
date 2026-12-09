#!/usr/bin/env node
/**
 * Kong-layer JWT test for notify-share (LOCAL).
 * Run WITHOUT --no-verify-jwt:
 *   npx supabase functions serve notify-share
 * Or full stack with verify_jwt from config.toml when edge runtime respects it.
 */
import { LOCAL_ANON_KEY, LOCAL_API_URL } from './integration-env.mjs';

const url = `${LOCAL_API_URL}/functions/v1/notify-share`;

async function main() {
  const noJwt = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: LOCAL_ANON_KEY },
    body: JSON.stringify({ recipientEmail: 'x@test.local', entityName: 'x' }),
  });
  const withGarbage = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: LOCAL_ANON_KEY,
      Authorization: 'Bearer not.valid.jwt',
    },
    body: JSON.stringify({ recipientEmail: 'x@test.local', entityName: 'x' }),
  });

  console.log(
    JSON.stringify(
      {
        target: url,
        note: '401 from Kong = gateway JWT on. 401/403 from JSON body = app-level only (--no-verify-jwt).',
        no_authorization: { status: noJwt.status, pass: noJwt.status === 401 },
        invalid_jwt: { status: withGarbage.status, pass: withGarbage.status === 401 },
      },
      null,
      2,
    ),
  );
  if (noJwt.status !== 401 || withGarbage.status !== 401) process.exitCode = 1;
}

main();