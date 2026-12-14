# PR #127 — owner merge approval checklist

**Branch:** `fix/regression-and-owner-qa`  
**Proposed merge SHA (after batched push):** `TBD` — see branch `fix/regression-and-owner-qa`

## Scope

- Audit PNG screenshots (`type: 'png'`, validation, `test-results/evidence` default)
- Video Studio: draft v2, logout clears session, marketing E2E with playback frame diffs
- Marketing wizard: `saveInFlightRef` blocks concurrent publish/draft submits
- `scripts/inspect-media-container.mjs` (container sniff only)
- Hebrew VAT owner doc (no DB)
- Public audit + future roadmap docs (no app behavior)
- **No** production data migrations

## Local verification (2026-12-14)

| Check | Result |
|-------|--------|
| `video-studio-marketing-sample.spec.ts` | **PASS** — 6 playback samples; `maxPairDiff>3`, `sigPairsAbove2≥3`, `currentTime` advances |
| `video-studio-draft-restore.spec.ts` | **PASS** (3 tests) |
| `audit-global-screens` anonymous | **PASS** |
| Full localDB (pre-fix marketing) | 321 pass, 2 fail (marketing + unrelated wizard timeout) |

## Pending before merge

- [ ] Owner **merge approval** for #127
- [ ] Push amended marketing test commit (one batch push → one Preview build)
- [ ] Re-run full localDB after push if required for CI record
- [ ] **No** production deploy / env changes without separate approval

## Preview / Video Studio

- URL returns **HTTP 200** (checked HEAD, no redeploy)
- **Same Supabase project** as production — use test broker only
- `VITE_ENABLE_VIDEO_STUDIO` on Preview requires **approved** Vercel env change + redeploy

## H.264

- MP4 container confirmed locally; **H.264 not verified** (`ffprobe` not installed on dev machine)