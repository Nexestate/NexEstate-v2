# Owner testing — Video Studio (flag off in production)

Production: `VITE_ENABLE_VIDEO_STUDIO` remains **disabled** on https://www.nexestate.co until owner sign-off.

## Authorized preview

1. **Vercel Preview** for PR #119 (branch `feat/video-studio-checkpoint-b`) with env:
   - `VITE_ENABLE_VIDEO_STUDIO=true`
   - Existing Supabase preview / staging credentials only (never production secrets in public forks).
2. Or **local:** `npm run dev` with `.env.local` pointing at **Supabase Local** and `VITE_ENABLE_VIDEO_STUDIO=true`.

## Suggested manual pass

1. Open `/broker/video-studio`.
2. Pick a **marketing listing** with gallery images — confirm thumbnails load and **do not** duplicate-upload to storage.
3. Add 2+ images, **reorder**, change **slide duration**, **preview** sequence.
4. Export **9:16**, **1:1**, **16:9** — confirm download is **WebM**, plays in Chrome, Hebrew readable.
5. Cancel mid-export — UI recovers.
6. Reload tab — **text fields** restore from session; re-add slides if needed.

## Sample files in repo

- `docs/samples/video-studio/showcase-9x16.webm`
- `docs/samples/video-studio/showcase-1x1.webm`
- `docs/samples/video-studio/showcase-16x9.webm`

Social upload: convert to **MP4 (H.264)** before Instagram/Facebook/TikTok (see `EXPORT_COMPATIBILITY.md`).