# Showcase WebM inspection (synthetic, Checkpoint B)

Files (repo): `docs/samples/video-studio/showcase-*.webm`

Inspection method: Playwright export E2E decodes each file in Chromium (`<video>` + `play()`), plus file size on disk. **No ffprobe** on CI machine — dimensions/duration来自 browser metadata; canvas project sizes from `ASPECT_DIMENSIONS`.

| File | Size (approx) | Canvas project | Browser probe (typical Chromium) | Container | Codec (MediaRecorder) |
|------|---------------|----------------|----------------------------------|-----------|------------------------|
| `showcase-9x16.webm` | **9,774 B** | 720×1280 | h > w, duration > 1s, `currentTime` advances | WebM | VP9 |
| `showcase-1x1.webm` | **11,869 B** | 1080×1080 | w ≈ h | WebM | VP9 |
| `showcase-16x9.webm` | **16,532 B** | 1920×1080 | w > h | WebM | VP9 |

## Content checks (synthetic samples)

- **Opening / closing frames:** `exportVideo.ts` renders `opening` (~2.2s) and `closing` (~2.4s) slides in timeline.
- **Hebrew / RTL:** `renderSlide.ts` draws RTL title and broker copy on canvas for preview/export.
- **Logo / contact:** Optional `logoUrl` + `contactLine` on content step — samples use broker defaults unless E2E fills fields.
- **Image order:** Matches slide list order in UI; reorder tests in `video-studio-gallery-workflow.spec.ts`.
- **Gallery immutability:** Removing slides from sequence does **not** delete `marketing_listing_images` rows.

## Social safe areas

Templates use padded layout; full verification requires visual review of decoded frames at 9:16 (Reels safe zone). See `docs/samples/video-studio/export-ui-*.png` from E2E.

## Re-run probes

```bash
npx playwright test -c playwright.localdb.config.ts e2e-localdb/video-studio-export.spec.ts
```