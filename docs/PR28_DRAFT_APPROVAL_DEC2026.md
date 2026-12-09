# PR #28 Draft — שיווק יחידות

**ענף:** `prep/marketing-local-integration`  
**סטטוס:** Draft · **לא לפרוד ללא אישור**

| יכולת | מצב |
|--------|-----|
| DB draft/publish/pause | **PASS** (`local-marketing-listings-integration.mjs`) |
| Full flow + cover + lead | `local-marketing-full-flow.mjs` |
| UI יחידה → טיוטה DB | `UnitListingDraftModal` + `ManagedUnitsSection` |
| תמונות | `uploadMarketingListingCover` → `property-images` |
| ליד סינתטי | `createSyntheticLeadFromListing` |
| חיפוש ציבורי באתר | **חלקי** — `fetchPublishedMarketingListings` (ללא דף ציבורי מלא) |
| Playwright UI local | **לא הושלם** |

**נדרש לפני אישור:** דף ציבורי, RLS Storage מלא, E2E Playwright, אין localStorage במסלול DB.