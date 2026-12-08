# NexEstate — Cloud staging (`nexestate-staging`) setup

**Purpose:** E2E with **Google OAuth** and isolated preview deploys. **Not required** for PR #34–#37 local Auth integration.

## Before you create anything

1. Sign in to [Supabase Dashboard](https://supabase.com/dashboard) → organization **`vibfmfmvkhypcwxfxulx`**.
2. **Settings → Billing / Usage** → confirm **free project quota** (typically 2 free projects per org).  
   - Production: **`ynpdtbgmbunntckqmcaf`** — do not modify Auth, RLS, or data.
3. If quota is full, pause an unused project or upgrade only with explicit approval (no paid services without sign-off).

## Create Supabase project

| Field | Value |
|--------|--------|
| Name | `nexestate-staging` |
| Region | Same as prod (EU) if possible |
| DB password | Store in password manager only — not in git |

After create: note **project ref**, **anon key**, **service_role** (server-only), **API URL**.

## Apply schema (staging only)

From this repo, linked to **staging ref** only:

```bash
supabase link --project-ref <STAGING_REF>
supabase db push   # only after review — never against ynpdtbgmbunntckqmcaf
```

Deploy Edge Functions to **staging** only. Use synthetic test users; no production customer data.

## Google OAuth (separate client)

1. [Google Cloud Console](https://console.cloud.google.com/) → project you control for NexEstate staging.
2. **APIs & Services → Credentials → Create OAuth client ID** (Web application).
3. Authorized JavaScript origins: `https://<your-staging-preview>.vercel.app`, `http://127.0.0.1:5173` (optional).
4. Redirect URIs: `https://<STAGING_REF>.supabase.co/auth/v1/callback`.
5. In **Supabase staging** → **Authentication → Providers → Google**: paste Client ID/Secret.  
   **Do not** change Google provider on production `ynpdtbgmbunntckqmcaf`.

## Vercel preview

1. [Vercel](https://vercel.com) → project **`nexestate_v2`**.
2. **Settings → Environment Variables** → scope **Preview** (not Production):
   - `VITE_SUPABASE_URL` = staging API URL  
   - `VITE_SUPABASE_ANON_KEY` = staging anon key  
3. Branch deploy e.g. `staging` or per-PR previews with Preview env only.
4. **Never** point Production env vars at staging Supabase or vice versa.

## Separation checklist

- [ ] Staging ref ≠ `ynpdtbgmbunntckqmcaf`
- [ ] Staging site URL ≠ `https://nexestate.co` / `https://www.nexestate.co`
- [ ] OAuth client IDs differ prod vs staging
- [ ] No production PII copied to staging
- [ ] Resend/email: staging API key or mock; `NOTIFY_SHARE_DISABLED=true` until approved

## Owner actions summary

| Step | Where |
|------|--------|
| Confirm free project slot | Supabase org billing |
| Create `nexestate-staging` | Supabase Dashboard |
| New Google OAuth client | Google Cloud Console |
| Wire Google to staging Auth | Supabase staging → Auth |
| Preview env vars | Vercel → nexestate_v2 → Preview |
| Optional: dedicated `staging` branch | GitHub |

Label test reports: **LOCAL TESTED** (127.0.0.1:54421) vs **STAGING TESTED** (cloud project above).