# Phase 10 Wave A — Release checklist (NexEstate)

**Production baseline before merge:** `ffe47e5`  
**Merged PR:** [#77](https://github.com/Nexestate/NexEstate-v2/pull/77) → **`4bd3a3b`** (merge commit on `main`)  
**Feature branch tip:** `0af3cfd`  
**Supabase project:** `ynpdtbgmbunntckqmcaf` only — apply **pending** migrations below (no blanket unrelated push).

**Production status (2026-12-10):** `20261220100000`, `20261220110000`, `20261220120000` applied via `node scripts/production-apply-sql.mjs` + ledger verified.

## Migrations (order)

1. `20261220100000_marketing_listing_videos.sql`
2. `20261220110000_marketing_video_limits_analytics.sql`
3. `20261220120000_broker_public_profiles_wave_b.sql` (Wave B foundation; safe with Wave A)

Apply via Supabase SQL migration pipeline or Dashboard → run each file once. Confirm `storage.buckets.file_size_limit` = **31457280** for `marketing-listing-videos`.

## Storage / plan notes (conservative)

| Limit | Value | Enforcement |
|-------|-------|-------------|
| Videos per listing | 3 (default) | Trigger + UI + upload pre-check |
| Max file size | 30 MB | Storage bucket + DB trigger |
| Future quotas | `profiles.marketing_video_max_count` / `marketing_video_max_bytes` | Subscriptions later — **no billing change in this release** |

Typical Supabase Free/Pro constraints still apply (total storage, egress, signed URL bandwidth). Monitor Dashboard → Storage / Usage; raise quotas only after explicit approval.

## Feature flags (Vercel `nexestate_v2`)

Enable after schema is live and Preview smoke passes:

- `VITE_ENABLE_MARKETING_VIDEO=true`
- `VITE_ENABLE_PROPERTY_REELS=true`

Without flags, `/reels` shows a disabled empty state; upload UI hidden.

### Vercel manual steps (owner)

1. Project `nexestate_v2` → Settings → Environment Variables → **Production**
2. Set `VITE_ENABLE_MARKETING_VIDEO` = `true`
3. Set `VITE_ENABLE_PROPERTY_REELS` = `true`
4. Deploy → confirm deployment SHA matches `main` HEAD
5. Smoke: `/reels`, `/market`, `/market/listing/<uuid>` (read-only), `/agent/<slug>` (after Wave B publish)

### Next migration (Wave B complete)

`20261220130000_wave_b_crm_account_video_quota.sql` — apply via:

```bash
node scripts/production-apply-sql.mjs 20261220130000 supabase/migrations/20261220130000_wave_b_crm_account_video_quota.sql
```

## QA completed (local)

- Vitest: **149/149**
- Bootstrap migrations: **42/42**
- `node scripts/local-marketing-video-security.mjs`: **10/10 PASS**
- Playwright `phase10-marketing-video.spec.ts`: **4/4** (synthetic `e2e-localdb/fixtures/synthetic-test.mp4`)

## Signed URLs

Public media uses `createSignedUrl` with **1800s** TTL (`MARKETING_SIGNED_URL_TTL_SECONDS`).

## Unpublish vs remove

- **Paused / draft:** videos remain in private bucket; hidden from gallery, Reels, and public views.
- **`removed`:** calls `revoke_marketing_listing_videos` (storage + rows).