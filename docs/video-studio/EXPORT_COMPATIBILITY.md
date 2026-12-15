# Video Studio — export compatibility (Checkpoint B)

NexEstate Video Studio exports **browser-native** video via `canvas.captureStream()` + `MediaRecorder`. On Chromium (Chrome / Edge) this is typically **WebM with VP9** (sometimes VP8). **It is not MP4/H.264** unless the browser reports `video/mp4` support for `MediaRecorder` (uncommon on desktop Chrome).

## What NexEstate ships today

| Output | Label in UI | Extension | Typical codec |
|--------|-------------|-----------|----------------|
| Canvas export | **WebM (VP9)** or **WebM (VP8)** | `.webm` | VP9 / VP8, often **no audio track** (slide show) |

Do **not** rename `.webm` as `.mp4`. The UI states: «לא MP4; הקובט יורד כ־WebM».

## Platform guidance (container / codec — not direct publishing)

Use **official** specs when preparing files for **manual upload** after download. NexEstate does **not** post to social APIs from Video Studio.

| Destination | Typical accepted container | Video codec | Practical note for WebM from Studio |
|-------------|---------------------------|-------------|-------------------------------------|
| **Instagram Reels / Stories** | MP4 or MOV | H.264 or HEVC, AAC audio | **WebM not supported** for in-app upload — transcode locally (e.g. free desktop tool) before upload |
| **Instagram feed video** | MP4 / MOV | H.264 | Same |
| **Facebook Reels / posts** | MP4 or MOV | H.264 recommended | **WebM often rejected** — transcode to MP4 |
| **WhatsApp** | MP4 common | H.264 | WebM support varies by client — prefer MP4 for sharing |
| **TikTok** | MP4 / MOV | H.264 | Upload MP4; WebM not typical |
| **Website / NexEstate listing** | MP4, WebM | varies | `<video>` on site can play WebM in Chrome/Firefox; Safari prefers MP4 |
| **NexEstate marketing reels bucket** | MP4, WebM, MOV | per `marketingVideoRules` | Uploaded separately from Video Studio file picker — not auto-upload from Studio export |

Sources: Meta/Instagram publishing specs (MP4/MOV, H.264/HEVC, AAC) — see e.g. [Instagram media guidelines](https://developers.facebook.com/docs/instagram-api/reference/ig-user/media#video-specifications) and help center Reels requirements.

## MP4 / H.264

**סטטוס 14.12.2026:** קודק H.264 **לא אומת** במכונה המקומית (`ffprobe` לא מותקן). בדיקת מיכל בלבד: `node scripts/inspect-media-container.mjs <file>`. לא לתייג ייצוא כ-H.264 ללא פלט `ffprobe`.

## Feasibility in-browser MP4 mux (no paid services)

| Approach | Verdict |
|---------|---------|
| `MediaRecorder` with `video/mp4` | **Rare** on Chrome — `MediaRecorder.isTypeSupported('video/mp4')` usually false |
| WebCodecs + MP4 muxer | Possible in theory; needs mux library, large bundle, Safari gaps — **not in v1** |
| **ffmpeg.wasm** | Free but **heavy** (tens of MB WASM), memory pressure on mobile — needs separate technical review before adoption |
| Server transcoding | **Out of scope** (paid / infra) |

**Product stance for current release:** ship honest **WebM** export; document that **social upload workflows require local MP4 conversion** until a reviewed client-side or server path exists.

## Browser support

| Browser | Export | Notes |
|---------|--------|-------|
| Chrome / Edge | WebM VP9/VP8 | **Supported** — E2E target |
| Firefox | WebM | Likely supported; not in CI matrix |
| Safari / WebKit | Limited | **Unsupported in CI** — documented skip |

## Broker-facing guidance (Hebrew UI already)

1. Export **WebM** from Studio.
2. For Instagram / Facebook / TikTok: convert to **MP4 (H.264)** with a desktop tool, then upload manually.
3. For NexEstate listing video slots: use the **marketing wizard video upload** (accepts MP4/WebM/MOV per rules), not automatic Studio push.