# MP4 / H.264 export — feasibility (Checkpoint B)

## Goal

Brokers need **MP4 (H.264)** for Instagram, Facebook, TikTok, and Safari playback. Current path: **WebM via `MediaRecorder` + `canvas.captureStream()`**.

## Options evaluated

| Approach | Chrome / Edge | Firefox | Safari | Bundle | Memory | Verdict |
|----------|---------------|---------|--------|--------|--------|---------|
| `MediaRecorder` + `video/mp4` | Rarely `isTypeSupported` | No | No | 0 | Low | **Use when true** — same pipeline as WebM |
| `MediaRecorder` WebM only | Yes (VP9/VP8) | Yes | Limited | 0 | Low | **Current default** |
| WebCodecs `VideoEncoder` (avc1) + **mp4-muxer** | Encoder often available | Partial | No | ~15–40 kB muxer + encoder path | **High** (frame buffers) | **Feasible but separate exporter** — 2–5× dev + QA; frame-by-frame encode vs real-time capture |
| **ffmpeg.wasm** | Yes | Yes | Slow | **~25 MB+** WASM | **Very high** | Rejected without formal review |
| Server transcoding | N/A | N/A | N/A | Paid infra | N/A | **Out of scope** |

## Licensing

- **mp4-muxer** (MIT): suitable for commercial use.
- **H.264**: browser encoders use platform codecs; patent pool applies to **distribution of encoders** — same as any web app using WebCodecs/MediaRecorder H.264 where available.

## Performance (WebCodecs path, if built)

- Must render each frame to `VideoFrame` at export resolution (720p–1080p).
- 20 s × 30 fps ≈ **600 frames** — CPU-heavy on mobile; would need lower FPS or longer export times.
- Lazy-loaded module (`import('./exportMp4WebCodecs')`) keeps initial bundle unchanged.

## Decision (v1 merge)

1. **Ship WebM** with honest labeling (`formatExportContainerLabel`).
2. **Auto-select MP4** when `MediaRecorder.isTypeSupported('video/mp4')` (implemented in `browserCapabilities` ordering — MP4 listed after WebM candidates but can be reordered when supported).
3. **Defer** WebCodecs + muxer to a follow-up PR unless owner prioritizes — documented blockers: Safari, mobile memory, duplicate export pipeline, QA matrix.
4. **Product stance:** Video Studio is **not** classified as “social-ready without conversion” until MP4 path is shipped or owner accepts WebM + local convert.

## User guidance

See `EXPORT_COMPATIBILITY.md` — convert WebM → MP4 (H.264) with a desktop tool before Meta/TikTok upload.