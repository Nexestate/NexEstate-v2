# אישור פריסה נפרד — Edge Function `public-sitemap`

**פרויקט:** Supabase `ynpdtbgmbunntckqmcaf` בלבד.  
**URL:** `https://www.nexestate.co`  
**Rewrite (קיים ב־Vercel):** `/sitemap.xml` → `https://ynpdtbgmbunntckqmcaf.supabase.co/functions/v1/public-sitemap`  
**סטטוס:** **לא לפרוס** עד אישור בעלים מפורש על ה־artifact המעודכן.

## שינוי checksum (חובה לאישור מחדש)

| שדה | ערך קודם (נדחה אחרי מדיניות טיוטות) | ערך נוכחי לאישור |
|-----|--------------------------------------|------------------|
| SHA-256 | `3BB910D4937C172F638EA4B937D98EF242469DF8A65AC610B9668760727370ED` | **`19A7BFCFDE7C22A356B753345846A9B3C37B6A67FA3DB92C1CA9AF0D323C227F`** |
| Size | 2685 | **2690** |
| סיבה | הוסרו נתיבי טיוטות משפטיות מה־sitemap | טיוטות נשארות נגישות באתר עם `noindex`, מחוץ ל־sitemap |

```powershell
Get-FileHash -Algorithm SHA256 supabase\functions\public-sitemap\index.ts
# Expected: 19A7BFCFDE7C22A356B753345846A9B3C37B6A67FA3DB92C1CA9AF0D323C227F
```

## מלאי מול sitemap

| שכבה | מספר | תוכן |
|------|------|------|
| מלאי HTML ציבורי (`publicRouteMeta`) | **21** | כולל טיוטות משפטיות |
| ערכים ל־sitemap / Edge `STATIC_PATHS` | **16** | בלי טיוטות משפטיות |
| דינמי מ־`public_*` | 0 כיום | מודעות/מתווכים/משרדים מפורסמים בלבד |

### `STATIC_PATHS` (16)

`/`, `/market`, `/reels`, `/auctions`, `/deals`, `/opportunities`, `/calculator`, `/prices`, `/solutions`, `/solutions/brokers`, `/solutions/agencies`, `/solutions/owners`, `/solutions/managers`, `/solutions/buyers`, `/contact`, `/help`

### מוחרגים מה־sitemap (נגישים + noindex)

`/terms`, `/privacy`, `/cookies`, `/listing-terms`, `/accessibility`

### מוחרגים תמיד

`/sign/*`, auth, `/broker/*`, `/buyer/*`, `/admin/*`, `/dashboard`, `/players` (הדגמה סינתטית)

## גרסה מאוחסנת כיום בפרודקשן (לפני פריסה)

`/sitemap.xml` החי מחזיר **8** כתובות ישנות (כולל `/terms` ו־`/privacy` — יש להסיר בפריסה החדשה לפי מדיניות הטיוטות).

## אימות מקומי

```powershell
node scripts/compare-sitemap-static-paths.mjs
# PASS inventory 21 | sitemap indexable 16 | Edge 16
```

## פקודת פריסה (רק אחרי אישור checksum החדש)

**זרימת בעלים מבוקרת** — לא לטעון אוטומטית מפתחות פרודקשן מצד הסוכן. הפקודה לביצוע ע״י בעלים / תהליך מאושר:

```bash
supabase functions deploy public-sitemap --project-ref ynpdtbgmbunntckqmcaf
```

אין שינוי Environment Variables. אין SQL/migrations.

## Rollback

Redeploy של גרסת המקור הקודמת הידועה (או ה־artifact עם 8 הנתיבים החיים כיום), ואז:

```powershell
(Invoke-WebRequest https://www.nexestate.co/sitemap.xml).Content
```

## אימות אחרי פריסה

```powershell
$xml = (Invoke-WebRequest https://www.nexestate.co/sitemap.xml -UseBasicParsing).Content
($xml | Select-String '<loc>' -AllMatches).Matches.Count   # ≥ 16
$xml | Select-String '/help|/contact|/solutions/brokers|/reels'
# חייב להיות ריק:
$xml | Select-String '/terms|/privacy|/cookies|/listing-terms|/accessibility|/sign/'
```

**אין** לבקש אינדוקס ב־Search Console בשלב זה.
