# Video Studio — security review (PR #119)

**Scope:** gallery access, export pipeline, session draft, untrusted images.  
**Verdict:** No code changes required for release blockers; follows existing marketing wizard RLS paths.

## Gallery authorization

- Listings: `fetchBrokerMarketingListingRefs(brokerId)` — only broker-scoped refs appear in the picker.
- Images: `fetchMarketingWizardEditBundle(listingId)` uses authenticated Supabase client; **RLS** on `marketing_listings`, `properties`, and `marketing_listing_images` must deny cross-broker reads (same path as marketing wizard).
- E2E: `video-studio-gallery.spec.ts` (isolation), `video-studio-gallery-workflow.spec.ts` (storage-backed select; DB row count unchanged after sequence edits).

## Cross-account media

- Studio does **not** write to gallery storage when composing a video — slides reference **signed/preview URLs** and optional local `blob:` uploads.
- Removing or reordering slides does **not** DELETE storage objects or image rows.

## Storage URLs & CORS

- Preview URLs from `resolveMarketingStorageUrl` — same as wizard; images drawn to canvas require CORS-suitable responses for export (browser limitation; failed loads surface as broken slide, not silent cross-tenant leak).

## Object URL lifecycle

- Local file picks use `URL.createObjectURL`; revoke on slide remove/unmount paths in `VideoStudioPage` (verify on future edits — object URL leaks are UX/memory only, not auth).

## Export cancellation

- `AbortController` aborts sleep loop; `exportVideo` rejects with `AbortError`; recorder stopped in `finally` — no orphan download on cancel (E2E: `video-studio-lifecycle.spec.ts`).

## Session draft

- Key: `nexestate-video-studio-draft-v2` in `sessionStorage` + `ownerUserId` (cleared if user mismatch).
- Gallery slides: stable `marketingImageId` only; URLs re-fetched on restore.
- Local slides: IndexedDB blobs keyed `{userId}:{slideId}` (not uploaded).
- E2E: `video-studio-draft-restore.spec.ts`.

## Branding / untrusted input

- User-supplied logo URL and contact line rendered on canvas — treat as **self-XSS** scope (broker owns their export). No server-side HTML injection.

## Private managed-property media

- Only **marketing listing** gallery images exposed through wizard bundle — not arbitrary `properties` document buckets. Unpublished/private listings still require broker RLS access; exported video is downloaded locally — **not auto-published** to public site.

## Recommendations (non-blocking)

1. Keep prod flag off until owner QA (`OWNER_TESTING.md`).
2. Future: explicit audit that `fetchMarketingWizardEditBundle` errors are user-visible when RLS denies access.