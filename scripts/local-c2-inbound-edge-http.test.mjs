import {
  C2_INGRESS_STAGE_ORDER,
  sampleInboundEmailPayload,
  signResendWebhookBody,
} from './local-c2-inbound-edge-http-lib.mjs';

let failed = 0;
const pass = (l) => console.log(`PASS ${l}`);
const fail = (l, d = '') => {
  console.log(`FAIL ${l}${d ? ` — ${d}` : ''}`);
  failed += 1;
};

const sigIdx = C2_INGRESS_STAGE_ORDER.indexOf('verify_signature');
const parseIdx = C2_INGRESS_STAGE_ORDER.indexOf('parse_json');
if (sigIdx < 0 || parseIdx < 0 || sigIdx > parseIdx) {
  fail('signature-before-parse stage order');
} else {
  pass('signature-before-parse stage order');
}

const secretBytes = Buffer.from('aGVsbG8=', 'base64');
const whsec = `whsec_${secretBytes.toString('base64')}`;
const body = sampleInboundEmailPayload();
const headers = signResendWebhookBody(whsec, 'evt_test', 1_700_000_000, body);
if (!headers['svix-signature']?.startsWith('v1,')) fail('sign headers');
else pass('sign headers');

console.log(failed === 0 ? '\nALL PASS (local-c2-inbound-edge-http lib)' : `\n${failed} FAIL`);
process.exit(failed ? 1 : 0);