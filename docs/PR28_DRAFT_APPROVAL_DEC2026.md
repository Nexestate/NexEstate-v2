# PR #28 Draft — שיווק יחידות

**ענף:** `prep/marketing-listings-schema-draft` @ **`cef5e9e`**
**סטטוס:** Draft · **LOCAL TESTED 2026-12-09** · **לא לפרוד ללא אישור** (`ynpdtbgmbunntckqmcaf`)

## מיגרציות (סדר החלה)

1. `supabase/migrations/DRAFT_20261207120000_marketing_listings.sql` — טבלאות + unique index לפרסום אחד ליחידה
2. `supabase/migrations/DRAFT_20261208120000_marketing_listings_rls.sql` — RLS ראשוני
3. `supabase/migrations/DRAFT_20261209170000_marketing_listings_public_leads.sql` — מחליף את (2) ומוסיף:
   - מדיניות מנהלים בלבד על טבלאות הבסיס (`owns_property` / שיתוף edit / admin)
   - טריגר `marketing_listings_guard` — פרסום רק ליחידה פנויה ללא חוזה פעיל; property/unit בלתי ניתנים לשינוי; חותמות זמן
   - טריגר על `property_units` — יחידה שהפכה ללא פנויה → המודעה מושהית אוטומטית
   - Views ציבוריים `public_marketing_listings` / `public_marketing_listing_images` (ללא `property_id`, `created_by`, איש קשר)
   - Bucket פרטי `marketing-listing-images` — קריאה אנונימית רק לתמונות של מודעה מפורסמת; כתיבה רק למנהל
   - `leads.marketing_listing_id`, `leads.unit_id` (additive)
   - RPC `submit_marketing_listing_lead` — אימות שדות, dedupe טלפון/24h, rate limit 20/10min

**אין** שינוי בטבלת `properties`, ב-`featured`, ב-`visibility` או בשכ״ד.

## מה מומש (UI)

| יכולת | קובץ |
|--------|------|
| פרסום יחידה פנויה (טבלה + כרטיס) | `ManagedUnitsSection.tsx` |
| טיוטה / עריכה / פרסום / השהיה / הסרה / פרסום מחדש | `UnitListingDraftModal.tsx` |
| גלריה + תמונת שער | `MarketingListingGallery.tsx` |
| ניהול מודעות + עריכה + צפייה ציבורית | `MarketingListingsTable.tsx`, `MyPropertiesPage.tsx` |
| חיפוש וסינון ציבורי | `/listings` — `PublicListingsPage.tsx` |
| דף מודעה + טופס ליד | `/listings/:id` — `PublicListingDetailPage.tsx`, `ListingLeadForm.tsx` |

Flag: `VITE_ENABLE_MARKETING_LISTINGS_DB=true` (כבוי בפרוד — המסכים מציגים "לא נמצאו מודעות" ולא נתוני דמו).

## בדיקות (Supabase Local)

`npx playwright test -c playwright.localdb.config.ts` — **6/6 PASS**:

1. ברוקר: טיוטה → 2 תמונות → החלפת שער → אישור פרסום (UI) ; DB: מודעה אחת, 2 תמונות, ללא קריאות ל-`*.supabase.co`
2. הנכס המנוהל, היחידה ושכ״ד ללא שינוי; אין נכס כפול
3. אנונימי: חיפוש לפי עיר + סינון מחיר; דף מודעה עם Signed URL; ליד נוצר עם `marketing_listing_id` + `unit_id`; שליחה חוזרת → אותו ליד
4. הפרדה: anon לא קורא טבלת בסיס/נכס/לידים; ה-view ללא `property_id`; משתמש מחובר לא מורשה לא קורא/מעדכן/יוצר; פרסום יחידה תפוסה נחסם בשרת
5. תמונת טיוטה לא נגישה לאנונימי; העלאה זרה נחסמת; פרסום כפול ליחידה נחסם
6. יחידה → תפוסה ⇒ מודעה מושהית, דף ציבורי "אינה זמינה"; פרסום מחדש נחסם עד שהיחידה פנויה; הסרה

גם: `scripts/local-marketing-listings-integration.mjs`, `scripts/local-marketing-full-flow.mjs` — PASS.

מדריך בעלים (גיבוי, סדר פריסה, שאילתות): `docs/OWNER_RELEASE_RUNBOOK_DEC2026.md` על ענף `feat/finance-ledger-local`.

## GO / NO-GO לפרוד

- [ ] אישור בעלים למיגרציות 1→3 בלבד (לא `db push` גורף)
- [ ] יצירת bucket `marketing-listing-images` (Storage — אישור נפרד)
- [ ] הפעלת `VITE_ENABLE_MARKETING_LISTINGS_DB` ב-Vercel רק אחרי המיגרציה
