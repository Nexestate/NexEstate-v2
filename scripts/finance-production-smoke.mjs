#!/usr/bin/env node
/**
 * Read-only production smoke checklist after Vercel finance flags + redeploy.
 * Usage: node scripts/finance-production-smoke.mjs [baseUrl]
 */
const base = (process.argv[2] || process.env.NEXESTATE_URL || 'https://nexestate.co').replace(/\/$/, '');

const CHECKS = [
  'לשונית כספים בכרטיס שוכר',
  'כספים ברמת הנכס',
  'אמצעי תשלום',
  'הוראות קבע',
  'צ׳קים',
  'חיובים נלווים',
  'מונים',
  'כרטסת שוכר',
  'חידוש חוזים אטומי (UI בלבד — ללא שמירה)',
  'תאימות תצוגת שכירות ומע״מ',
];

console.log(`NexEstate Finance + Renewal smoke (manual UI) — ${base}`);
console.log('Prerequisites: VITE_ENABLE_FINANCE_LEDGER, VITE_ENABLE_LEASE_RENEWAL_ATOMIC, VITE_ENABLE_LEASE_RENEWAL=true + Production redeploy.');
console.log('Rules: no real charges, no contract writes, no customer emails.\n');

for (const [i, label] of CHECKS.entries()) {
  console.log(`  ${i + 1}. [ ] ${label}`);
}

let bundleOk = false;
try {
  const res = await fetch(`${base}/`);
  const html = await res.text();
  bundleOk = res.ok;
  const hints = ['finance', 'כרטסת', 'lease-renewal'].filter((h) => html.toLowerCase().includes(h));
  console.log(`\nHomepage fetch: ${res.status} ${bundleOk ? 'OK' : 'FAIL'}`);
  if (hints.length) console.log('HTML keyword hints (non-authoritative):', hints.join(', '));
} catch (e) {
  console.error('\nHomepage fetch failed:', e.message);
}

process.exit(bundleOk ? 0 : 1);