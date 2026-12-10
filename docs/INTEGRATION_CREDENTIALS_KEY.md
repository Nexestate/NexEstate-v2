# INTEGRATION_CREDENTIALS_KEY (NexEstate prod)

**Project:** `ynpdtbgmbunntckqmcaf` only.

## Format

- **32 random bytes**, encoded as **standard base64** (no quotes in the secret value).
- Used by Edge `save-integration-connection` with **AES-256-GCM** (`credential-crypto.ts`).

## Rules

- Never commit, log, or expose in frontend / `VITE_*`.
- Recovery copy lives **outside the repo** (e.g. `~/.nexestate-secrets/integration-credentials-key.recovery`) — back up in a password manager.
- **Do not overwrite** an existing Supabase secret if already set (rotate only with a planned re-encrypt).

## Setting the secret

1. Prefer `node scripts/set-integration-encryption-key.mjs` on a machine whose Supabase access token has **`edge_functions_secrets_write`**.
2. If CLI fails with missing permission: Supabase Dashboard → **Project Settings → Edge Functions → Secrets** → add `INTEGRATION_CREDENTIALS_KEY`.
3. Redeploy `save-integration-connection` after the secret exists.

## Audit (no values)

```bash
node scripts/audit-integration-credentials.mjs
```

| `format` | Meaning |
|----------|---------|
| `encrypted_v1` | AES envelope (`iv` + `ciphertext`) |
| `legacy_plaintext_risk` | Re-save via Edge (disconnect + connect) per tenant — never export JSON |
| `empty` | No credentials stored |

## Local QA

- Copy key to local Edge (same recovery file, no overwrite):  
  `node scripts/sync-local-integration-key-from-recovery.mjs`  
  Writes `supabase/.env.local` and `supabase/functions/.env`, then restart `npx supabase start`.
- Synthetic credentials only; do **not** set `INTEGRATION_ALLOW_PRODUCTION` for QA.
- `node scripts/local-integration-security.mjs` — **4/4**
- `node scripts/local-integration-encrypt-roundtrip.mjs` — encrypt save + REST deny
- `node scripts/verify-integration-secret-config.mjs` — prod secret name/digest only