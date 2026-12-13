# Phase 10 — Marketing & AI Platform (Master Plan)

**Baseline:** `main` **`f5f34fd`** (PR #105) · Production = **`f5f34fd`** (GitHub Deployments, 12.12.2026) · bundle `index-ByUc-xNT.js`.  
**Scope:** NexEstate only (`ynpdtbgmbunntckqmcaf`). No new Supabase projects, no paid transcoding/CDN without approval.

## Principles

- **Managed vs marketing:** נכס מנוהל פרטי; פרסום ציבורי רק `marketing_listings` ב-`lifecycle_status = published` (לא `featured` בלבד).
- **Media:** bucket חדש `marketing-listing-videos` — **לא** `property-images` legacy.
- **AI / תשלום:** כל ספק בתשלום (AI, CDN, transcoding) — אישור מפורש לפני הפעלה.
- **Feature flags:** `VITE_ENABLE_MARKETING_VIDEO`, `VITE_ENABLE_PROPERTY_REELS`.

## Architecture (media)

| Layer | Choice |
|-------|--------|
| DB | `marketing_listing_videos`, `marketing_listing_events` |
| Storage | `marketing-listing-videos` (private bucket, RLS כמו תמונות מודעה) |
| Public read | `marketing_listing_is_published()` + `can_manage_marketing_listing()` |
| URLs | `createSignedUrl` (~30 דק) לציבור ולבעלים |
| Unpublish | הסתרה ציבורית בלבד; מחיקת קבצים רק ב-`removed` + `revoke_marketing_listing_videos` |
| Limits | 3 סרטונים · 30MB (DB + Storage + UI) · MP4/WebM/MOV |

**עלויות פוטנציאליות (לא מופעל):** transcoding (Mux/Cloudflare Stream), CDN ייעודי, AI video — מתועד ב-Wave E; אין שדרוג תוכנית Supabase אוטומטי.

## Waves & acceptance

### Wave A — Property Video & Reels (מימוש ראשון)

| Deliverable | Acceptance |
|-------------|------------|
| העלאת סרטון במודעה | Unit modal + אשף נכס לשיווק (מכירה) · progress/error/retry |
| גלריה ציבורית | `/market/listing/:id` — תמונות + וידאו, ללא autoplay audio |
| פיד Reels | `/reels` — מודעות מפורסמות עם `vertical`/`reel_primary` בלבד |
| אנליטיקה בסיס | `record_marketing_listing_event` + dedupe 24h per session |
| QA | Vitest · Playwright local · RLS script · bootstrap migration |

### Wave B — Public broker profiles

- `/broker/:slug`, משרד תיווך, טופס ליד → CRM, opt-in בלבד.

### Wave C — CRM client ↔ marketing listing match

| Deliverable | Acceptance |
|-------------|------------|
| `matching_preferences` על `clients` | סוג עסקה, אזור, שכונה, חובה/מועדף, מסחרי (schema v1) |
| `matchingService.findMatchesForClient` | מודעות **published** של המתווך בלבד |
| `clientMatchExplain` | `fitLevel` + met/gaps/unknown — **ללא אחוזים** |
| `client_listing_offers` | היסטוריית הצעות, UNIQUE (client, listing), RLS לפי `broker_id` |
| CRM UI | העדפות, חיפוש מחדש, מודעה/סרטון, קישור, WhatsApp ידני, סימון כהוצע |
| QA | Vitest **4/4** · Playwright `phase10-crm-matching.spec.ts` **8/8** (local-db) |
| היקף חיפוש | `mine` · `marketplace` · `office` (משרד — רק מתווכים בהסכמה, נתוני מרקטפלייס) |

חיפוש חכם/AI ציבורי (Phase 10 discovery) נשאר ב-Wave F; אין חשיפת נכסים מנוהלים.

### Wave D — Marketing analytics dashboard

- צפיות, וידאו, לידים, המרות — נתונים אמיתיים בלבד.

**סטטוס (12.12.2026):** **בוצע חלקית.** הבסיס ב-`/broker/marketing-performance` («ביצועי שיווק»). חסרים: השלמות וידאו ושיעור השלמה, מועדפים, צפיות ייחודיות אמיתיות, השוואה לתקופה קודמת, טווח מותאם, ביצועי משרד והמלצות. ראו `WAVE_D_ACCEPTANCE_REVIEW_20261212.md`.

| נושא | יישום |
|------|-------|
| מקור נתונים | `marketing_listing_events` (קיים) + `leads` שנוצרו מטופס המודעה (`source = 'marketing_listing'`) |
| RPC | `my_marketing_listing_performance(p_since)` — SECURITY INVOKER, רק מודעות שבהן `properties.broker_id = auth.uid()` (גם לאדמין), ללא `anon` |
| ליד ≠ לחיצה | «יצירת קשר» פותח טופס ונספר כלחיצה; ליד = טופס שנשלח ונרשם ב-CRM (`submit_marketing_listing_lead`, דה-דופ 24 שעות לטלפון) |
| שיעור המרה | מוצג רק מ-30 צפיות ייחודיות ומעלה |
| רישום אירועים | לא תלוי עוד בדגל הווידאו (קודם: אפס אירועים בפרודקשן) |
| תיקון ציבורי | כפתור «יצירת קשר» במודעה ציבורית לא עשה דבר (רק אירוע); טופסי פנייה בפרופיל מתווך/משרד ללא תוויות, ובמשרד — כישלון שקט. כעת `PublicLeadForm` משותף |
| QA | `wave-d-marketing-performance.spec.ts` 2/2 · Vitest |

### Wave E — Video Studio (Checkpoint B — Dec 2026)

| נושא | סטטוס |
|------|--------|
| דגל מוצר | `VITE_ENABLE_VIDEO_STUDIO` / דמו |
| מסלול | `/broker/video-studio` |
| ייצוא | Canvas + `captureStream` + `MediaRecorder` (ללא ספק AI בתשלום) |
| יחסים | 9:16, 1:1, 16:9 |
| QA | `e2e-localdb/video-studio-export.spec.ts` (Chromium) |
| PR | `feat/video-studio-checkpoint-b` (בהכנה) |

### Wave F — SEO / AEO / Marketplace

- URLs, schema, sitemap — מידע ציבורי בלבד.

**סטטוס (דצמבר 2026):** בסיס בוצע.

| נושא | יישום |
|------|-------|
| `robots.txt` | קודם הוחזר HTML של האפליקציה (200 `text/html`). כעת קובץ טקסט: חוסם `/broker/`, `/admin/`, `/sign/`, אזורי תפקידים ו-auth; מפנה ל-sitemap |
| `sitemap.xml` | Edge Function `public-sitemap` (anon בלבד, מתצוגות `public_*`): עמודים סטטיים + מודעות מפורסמות + פרופילי מתווך/משרד מפורסמים. אומת מקומית (137 כתובות = ספירת התצוגות). נפרס לפרודקשן באישור הבעלים (12.12.2026); בפרודקשן 8 כתובות סטטיות — אין עדיין מודעות או פרופילים מפורסמים. מוגש דרך rewrite ב-`vercel.json`; ה-gateway של Supabase מחזיר `text/plain`, ולכן `Content-Type: application/xml` נקבע ב-Vercel |
| Metadata | `setPublicPageMeta` משחזר את כל התגיות בעזיבת העמוד (קודם canonical/og:url נשארו של העמוד הקודם); ברירות מחדל ב-`index.html` |
| JSON-LD | בית: `Organization` + `WebSite` + `FAQPage`; מודעה: `RealEstateListing` + `Offer` ב-ILS, **ללא כתובת רחוב**; מתווך/משרד: `RealEstateAgent` |
| `/sign/:token` | `noindex, nofollow`, ללא canonical (לא חושפים טוקן) |
| קישורים מזויפים | הוסרו מהפוטר: אודות/בלוג/קריירה (→ `/`), «מדריכים» (→ `/market`), אייקוני רשתות (`#`); «צוות» תוקן ל«שחקני שוק» |
| QA | `wave-f-seo.spec.ts` 4/4 · Vitest |
| מגבלה | SPA: סורקי תצוגה מקדימה ללא JS (WhatsApp/Facebook) רואים את ברירות המחדל של `index.html`. תצוגה מקדימה לכל מודעה דורשת prerender/Edge Middleware — שלב הבא |

## Open items (from stabilization — not reopened)

- Legacy `property-images` public-read migration plan.
- Visual PDF audit (6 samples).
- Admin dark/WebKit matrix extension.
- Live auctions / real payments.

## Wave A PR checklist

1. Migration `20261220100000_marketing_listing_videos.sql`
2. UI + services (this branch)
3. `node scripts/local-db-full-bootstrap.mjs`
4. Vitest + Playwright `phase10-marketing-video.spec.ts`
5. PR → CI → merge → `verify-production-phase9` (flags off בפרוד עד אישור)

## Execution log (Dec 2026)

### Production verify (PR #83)
| בדיקה | תוצאה |
|-------|--------|
| `node scripts/verify-production-phase10.mjs` | **PASS** — GitHub Production **`157e32c`** ≡ `origin/main` |
| Bundle | `index-D9z1j-5H.js` — markers #80/#81 + מדיה lifecycle |

### Production verify (PR #82)
| בדיקה | תוצאה |
|-------|--------|
| GitHub Production | **`f02a74b`** — מטריצת אשף + playback |
| Bundle | `index-Ci41RXnW.js` |

### QA אשף שיווק — מטריצה ויזואלית + E2E (PR **#82** · merge SHA **`f02a74b`**)

| פריט | סטטוס |
|------|--------|
| מטריצת צילומים 7 שלבים | `playwright.phase10-wizard-visual.config.ts` — Chromium/WebKit × desktop/mobile × light/dark · RTL = `locale: he-IL` בכל הרצה |
| צילומים | `docs/screenshots/phase10/matrix/` (מגורים + חנות מסחרית בדסקטופ + עריכה) |
| `marketing-wizard-novideo.spec.ts` | טיוטה → עריכה → פרסום ללא דגל וידאו — **PASS** |
| תיקון `marketing_listing_target_immutable` | שמירת `unit_id` בטיוטה (`ensurePrimaryMarketingUnit` תמיד באשף) |
| `marketing-wizard-video-playback.spec.ts` | Chromium + WebKit: העלאה באשף → פרסום → `currentTime` בציבורי → Reels — **PASS** |
| בדיקות Playwright — ספירה | **13** (`marketing-property-wizard`) + **1** (`marketing-draft-isolation`) + **4** (`phase10-marketing-video`) + **1** (novideo מלא) + **1** (playback×2 דפדפנים) — לא לערבב עם ספירת 17 בקובץ משולב ישן |

### Wave C — CRM matching (PR **#84** · merge **`ab72ac7`**)

| פריט | סטטוס |
|------|--------|
| Migration `20261220160000` | **בפרוד** (`matching_preferences`, `client_listing_offers` + RLS) |
| `clientMatchExplain` + `matchingService` | מימוש + Vitest **4/4 PASS** |
| CRM UI | `ClientFormModal`, `CrmClientWorkspacePanel`, `ClientPropertyMatchList` |
| `phase10/crm-matching-plus` | היקף חיפוש + הרחבת E2E (PR TBD) |
| `phase10-crm-matching.spec.ts` | **8/8 PASS** local-db (PR #84 baseline + plus) |
| Migration `20261220160500` | `min_rooms` / `min_area` על `clients` (bootstrap + prod) |
| verify script | כולל בדיקת סכמת Wave C בפרוד |

### E2E מדיה ו-lifecycle (PR **#83** · merge **`157e32c`**)
| בדיקה | תוצאה |
|-------|--------|
| `phase10-marketing-media-e2e.spec.ts` | **3/3 PASS** — השהיה/פרסום מחדש ב-UI, מחיקת וידאו+אחסון, בידוד RLS בין מתווכים |
| Playability | `decode_error` חוסם פרסום; `timeout` → אימות חוזר בפרסום; אזהרה בלבד בעריכה |
| UI | כפתורי «השהיית פרסום» / «פרסום מחדש» ב-`MyPropertiesPage` |
| מטריצה ויזואלית | פרויקטים נוספים + מסחרי WebKit desktop; עריכה ב-desktop-light (שני דפדפנים) |

### Media remainder (PR TBD · `phase10/marketing-media-remainder`)

| בדיקה | תוצאה |
|-------|--------|
| `phase10-marketing-media-remainder.spec.ts` | **5/5 PASS** — retry, החלפה, יתומים, revoke+removed, מקביליות |
| שירות | `storageUploadWithRetry`, `replaceMarketingListingVideo`, `cleanupFailed…`, כפילויות לפי כותרת+גודל |
| מיגרציה | `20261221120000` — `revoke_marketing_listing_videos` בלי DML ישיר ל-`storage.objects` |

### המשך

- Wave E (Video Studio) — לפי `FUTURE_MARKETING_AI_ROADMAP.md`.

### Wave B+ — משרדי תיווך: חברות בהסכמה

| נושא | יישום |
|------|-------|
| ליקוי אבטחה שתוקן | לבעלי משרד הייתה הרשאת `FOR ALL` על שורות החברות, ולכן יכלו לסמן `consented_at` למתווך שלא הסכים ולהציג אותו בעמוד המשרד. שוחזר מקומית בטרנזקציה שבוטלה |
| מודל | `role` (`admin` / `agent`; הבעלים מוגדר ב-`owner_user_id`), `status` (`invited` / `active` / `declined` / `left`), `invited_by`, `responded_at` |
| RLS | SELECT בלבד: המתווך רואה את השורות שלו; בעלים ומנהלי משרד רואים את שורות המשרד. כל הכתיבה דרך RPC |
| RPC | `invite_agency_member` (לפי כתובת פרופיל ציבורי מפורסם — ללא חיפוש לפי אימייל), `respond_agency_invite`, `set_my_agency_display`, `leave_agency`, `remove_agency_member`, `set_agency_member_role` (בעלים בלבד), `my_agency_memberships`, `agency_members_for_manager`, `my_agency_colleague_ids` |
| תפקידים | בעלים: הכול. מנהל/ת משרד: הזמנה והסרה של מתווכים (לא של מנהלים). מתווך/ת: ללא ניהול |
| בידוד | אין שום מדיניות על `leads`, `clients`, נכסים מנוהלים או כספים שמתייחסת לחברות במשרד. התאמת «נכסי המשרד» מסננת רק את `public_marketing_listings` |
| תוקן | התאמת «נכסי המשרד» לא עבדה לחבר שאינו בעלים (RLS חסם קריאת המשרד והעמיתים) — כעת `my_agency_colleague_ids` |
| UI | הגדרות › פרופיל שיווקי: «צוות המשרד» (הזמנה, תפקיד, הסרה), «המשרדים שלי» (אישור/דחייה, הצגה בעמוד המשרד, עזיבה). עמוד `/agency/:slug`: «הצוות» — רק מתווכים פעילים שבחרו להופיע. לידים: תוויות מקור בעברית |
| QA | `wave-b-plus-agency-membership.spec.ts` 5/5: זיוף הסכמה ב-INSERT, ב-UPDATE ובאישור בשם המתווך; ללא דליפת לידים/לקוחות בשני הכיוונים (כל seed מאומת, כל שאילתה בודקת שגיאה); מגבלות תפקידים ו-anon; דחייה וחסימת הזמנה חוזרת ל-30 יום; הסתרה ועזיבה; זרימת UI מלאה |
| סקירה עצמאית | שני ממצאי P1 תוקנו: שורות קיימות עם `consented_at` אינן נחשבות הסכמה (מאופסות ל-`invited`), ובדיקת מסלול ה-UPDATE נוספה. תוקנו גם: הצגה בעמוד המשרד כבויה כברירת מחדל, חסימת הזמנה חוזרת אחרי דחייה, מרוץ ב-`ON CONFLICT`, שינוי תפקיד רק לחבר פעיל, `search_path = public, pg_temp`, ניסוח הודעות, נגישות כפתור הסרה, הדבקת כתובת מלאה של פרופיל |
| נותר (P2) | התראה למתווך על הזמנה (כרגע מופיעה בהגדרות בלבד, והניסוח אומר זאת); הצגת שם המזמין בכרטיס ההזמנה; הצגת בעלי המשרד ב«הצוות»; מגבלה יומית לכל מזמין |
| פרודקשן | 0 משרדים ו-0 שורות חברות (בדיקת קריאה) — אין נתונים קיימים שמושפעים |