# Video Studio — owner acceptance (production flag OFF)

Production **www.nexestate.co** has `VITE_ENABLE_VIDEO_STUDIO=false`. Use the steps below only on **preview** or **local**.

## Preview URL (main branch, verify before use)

Latest GitHub Preview deployment (rotates with each merge):

**https://nexestatev2-80kj9shrv-nexus-d804.vercel.app**

Confirm in GitHub → Actions / Deployments → **Preview** → open current `target_url` for commit `4242e5c` or newer.

### Required Vercel env (Preview only)

In Vercel project **nexestate_v2** → Settings → Environment Variables → **Preview**:

| Variable | Value |
|----------|--------|
| `VITE_ENABLE_VIDEO_STUDIO` | `true` |
| `VITE_SUPABASE_URL` | Same as existing preview/staging (project `ynpdtbgmbunntckqmcaf` publishable URL) |
| `VITE_SUPABASE_ANON_KEY` | Existing preview anon key |

Redeploy preview after changing env. **Do not** enable on **Production** until sign-off.

### Data isolation

- Preview uses the **same Supabase project** as production unless you maintain a separate preview ref — **use a dedicated broker test account**; do not use live owner CRM/finance for experiments.
- Studio exports are **local downloads only**; gallery picks do **not** re-upload listing images.

## Access path

1. Open `https://<preview-host>/login`
2. Sign in as approved **broker** test user (register allowlisted test email on preview if needed).
3. Navigate: **שיווק ותיווך → סטודיו וידאו** or `/broker/video-studio`

## Workflow

| Step | Action |
|------|--------|
| Images | Select marketing listing → tick gallery thumbnails → **הוספת N תמונות לרצף**; optional local files (IndexedDB, not uploaded) |
| Order / duration | ↑↓ reorder; sliders for **משך שקף** |
| Draft | Reload page — gallery slides restore by **image id** (not signed URLs) |
| Content | Title, price, location, Hebrew copy |
| Export | Choose aspect + template → **ייצוא WebM/MP4** (browser-dependent) → file downloads |
| Cancel | **ביטול ייצוא** during export |

## Reference samples (repo)

- `docs/samples/video-studio/marketing-realistic-9x16.webm` (or `.mp4` from Chromium)
- Regenerate: `npx playwright test -c playwright.localdb.config.ts e2e-localdb/video-studio-marketing-sample.spec.ts`

## Codec check (local)

```bash
node scripts/inspect-media-container.mjs docs/samples/video-studio/marketing-realistic-9x16.webm
```

Install `ffprobe` optionally for definitive H.264 verification on MP4 exports.