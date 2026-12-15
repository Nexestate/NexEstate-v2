# SEO דינמי עתידי — מודעות / מתווכים / משרדים (טיוטת תכנון)

**סטטוס:** תיעוד בלבד. **אין** יישום SSR דינמי בשחרור הנוכחי.

## יעדים

| דרישה | גישה מוצעת |
|--------|-------------|
| מודעה חדשה שפורסמה מתגלית בלי deploy מלא לכל מודעה | `public-sitemap` קורא מ־`public_marketing_listings` בזמן בקשה (כבר בקוד Edge); מטא HTML ראשוני — אופציה B למטה |
| עדכון title / description / canonical | מקור אמת = שורות ב־`public_*` בלבד; מטא בבילד או ב־Edge HTML לפי בחירה |
| הסרה מיידית מאינדוקס כשלא מפורסם | view ציבורי מפסיק להחזיר את השורה → נעלם מה־sitemap בתוך TTL מטמון (כיום `max-age=3600`); אין קבצי dist ישנים אם לא מייצרים HTML דינמי בבילד ברירת מחדל |
| בידוד נתונים ציבוריים | רק `anon` + views `public_*` (RLS/view gates); אין service role בדפדפן |
| עלויות מבוקרות | להימנע מ־Edge SSR לכל צפייה; להעדיף sitemap חי + HTML סטטי בבילד או CDN cache |

## אפשרויות (לא מיושמות עדיין)

### A — Sitemap חי בלבד (מינימום)
- Edge `public-sitemap` כבר מושך מ־`public_*`.
- דפי ישות נשארים SPA + `setPublicPageMeta` אחרי hydration.
- **יתרון:** אפס עלות per-pageview מעבר ל־sitemap.
- **חיסרון:** זחלנים בלי JS רואים shell כללי.

### B — HTML דינמי בבילד Vercel (מומלץ כשיהיו שורות)
- דגל אישור: `NEXESTATE_DYNAMIC_SEO_MODE=production` + ref `ynpdtbgmbunntckqmcaf` + `ALLOW_DYNAMIC_SEO_REMOTE=1`.
- סקריפט קיים: `scripts/generate-dynamic-public-html.mjs` (רק `public_*`).
- כל deploy מתחיל מ־`clean-dynamic-seo-dist` → אין קבצים למודעות שבוטלו.
- **עלות:** דקות Build בלבד בעת שחרור frontend — לא Edge לכל משתמש.

### C — Edge HTML לכל מודעה (לא מומלץ כעת)
- Invocation לכל בקשת עמוד; עלות שוטפת גבוהה יותר; מורכבות cache/invalidation.

## מה לא לעשות

- לא לכלול drafts / CRM / signing / authenticated.
- לא לבקש אינדוקס לפני שיש תוכן מפורסם אמיתי ב־`public_*`.
- לא לשנות env גלובלי בלי אישור בעלים.
