# Checkpoint B — Video Studio (in progress)

**Branch:** `feat/video-studio-checkpoint-b`  
**Flag:** `VITE_ENABLE_VIDEO_STUDIO=true` (local Playwright preview enables it)

## Delivered in PR

- `/broker/video-studio` — 4-step wizard (images → content → template/aspect → preview/export)
- Templates: classic / bold / minimal
- Aspects: 9:16, 1:1, 16:9
- Browser export via canvas `captureStream` + `MediaRecorder` (no paid transcoding)
- Capability banner when unsupported
- E2E: `video-studio-export.spec.ts` (Chromium download)
- Vitest: aspect dimensions

## QA (requires Docker)

```bash
npx supabase start
npx playwright test -c playwright.localdb.config.ts e2e-localdb/video-studio-export.spec.ts
```

## Next

- Property image picker from existing listings
- Richer transitions + in-page `<video>` preview of blob
- WebKit export path / shorter test durations
- Production flag rollout after owner QA