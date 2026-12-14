# Video Studio — local owner acceptance (prod flag OFF)

## Prerequisites

- Supabase **Local**: `supabase start` (default `http://127.0.0.1:54421`)
- `.env.local`:

```env
VITE_SUPABASE_URL=http://127.0.0.1:54421
VITE_SUPABASE_ANON_KEY=<local anon from supabase status>
VITE_ENABLE_VIDEO_STUDIO=true
```

## Run

```bash
npm run dev
```

1. Register/login as local broker test user (`@test.local` allowlisted in local stack).
2. Open **http://localhost:5173/broker/video-studio**
3. Create a marketing listing with gallery images (wizard) or upload local PNGs.
4. Export 9:16 — download WebM or MP4 depending on browser.
5. Reload page — verify gallery slide order/duration restore.
6. **Logout** — session draft cleared.

## Codec check (optional)

Install [ffmpeg](https://ffmpeg.org/) locally, then:

```bash
ffprobe -v error -select_streams v:0 -show_entries stream=codec_name,width,height,duration -of default=noprint_wrappers=1 docs/samples/video-studio/marketing-realistic-9x16.mp4
```

Without ffprobe: `node scripts/inspect-media-container.mjs <file>` (container only).

## Samples in repo

`docs/samples/video-studio/marketing-realistic-9x16.mp4` (~35KB synthetic, **not** professional photography).