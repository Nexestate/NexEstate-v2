# אישור פריסה נפרד — Edge Function `public-sitemap`

**פרויקט:** Supabase `ynpdtbgmbunntckqmcaf` בלבד. **לא לפרוס** עד אישור בעלים מפורש.

## שינוי בקוד (מקומי)

קובץ: `supabase/functions/public-sitemap/index.ts`

```diff
 const STATIC_PATHS = [
   '/',
   '/market',
+  '/reels',
   '/auctions',
   '/deals',
+  '/opportunities',
   '/calculator',
   '/prices',
   ...
   '/contact',
+  '/help',
   '/terms',
   '/privacy',
 ];
```

**שים לב:** `/help` נוסף למלאי המקומי ולקוד ה-Edge — **אין לפרוס** עד אישור בעלים נפרד.

## כתובות סטטיות צפויות אחרי פריסה

(בנוסף למודעות/פרופילים מפורסמים מ-`public_*` views)

| URL |
|-----|
| https://www.nexestate.co/ |
| https://www.nexestate.co/market |
| https://www.nexestate.co/reels |
| https://www.nexestate.co/auctions |
| https://www.nexestate.co/deals |
| https://www.nexestate.co/opportunities |
| https://www.nexestate.co/calculator |
| https://www.nexestate.co/prices |
| https://www.nexestate.co/solutions |
| https://www.nexestate.co/solutions/brokers |
| https://www.nexestate.co/solutions/agencies |
| https://www.nexestate.co/solutions/owners |
| https://www.nexestate.co/solutions/managers |
| https://www.nexestate.co/solutions/buyers |
| https://www.nexestate.co/contact |
| https://www.nexestate.co/help |
| https://www.nexestate.co/terms |
| https://www.nexestate.co/privacy |

**לא כלול:** `/sign/*`, `/broker/*`, `/admin/*`, `/buyer/*`, dashboard, auth.

## פרודקשן נוכחי (לפני Edge deploy)

נבדק בעבר: ~8 כתובות סטטיות בלבד (ללא reels/opportunities). **קוד מקור כבר כלל רוב דפי הפתרונות** — פרודקשן לא עודכן.

## אימות אחרי פריסה (בעלים)

```powershell
(Invoke-WebRequest -Uri "https://www.nexestate.co/sitemap.xml" -UseBasicParsing).Content |
  Select-String "solutions/brokers|/reels|/opportunities"
```

## פקודת פריסה (רק בעלים)

```bash
supabase functions deploy public-sitemap --project-ref ynpdtbgmbunntckqmcaf
```

אין שינוי env. אין מיגרציה DB.