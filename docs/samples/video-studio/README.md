# Video Studio synthetic samples

Generated locally by `e2e-localdb/video-studio-export.spec.ts` (Chromium). **Not MP4** unless the browser reports `video/mp4` support (Chromium on Windows typically exports **WebM VP9**).

| Aspect | Canvas (project) | Typical probe (Chromium) | Container |
|--------|------------------|--------------------------|-----------|
| 9:16 | 720×1280 | h > w | WebM |
| 1:1 | 1080×1080 | w ≈ h | WebM |
| 16:9 | 1920×1080 | w > h | WebM |

Open `.webm` files in Chrome/Edge/VLC. WebKit export is skipped in CI (VP9 instability).

Re-run:

```bash
npx playwright test -c playwright.localdb.config.ts e2e-localdb/video-studio-export.spec.ts
```