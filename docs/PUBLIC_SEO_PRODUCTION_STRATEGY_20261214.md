# אסטרטגיית SEO לפרודקשן — 14.12.2026

## מה נכלל ב-artifact ברירת מחדל (`npm run build`)

1. Vite `dist/` + **15** דפי שיווק סטטיים (`generate-public-route-html.mjs`): מטא + `#public-static-content` + קישורים פנימיים.
2. **אין** עצי `dist/market/listing`, `dist/agent`, `dist/agency` — נמחקים ב-`clean-dynamic-seo-dist.mjs` ונחסמים ב-`verify-dist-production-seo.mjs`.

## Vercel — סדר הגשה

- קבצים סטטיים ב-`dist/**/index.html` מוגשים **לפני** rewrite ל-`/index.html` (התנהגות Vercel סטנדרטית).
- מומלץ לאשר ב-Preview: `curl -sI https://<preview>/solutions/brokers` — 200 + `text/html` עם `<h1>` בגוף.
- **לא שינינו** `vercel.json` בלי אישור בעלים. אם Preview לא מגיש נתיבים סטטיים, להוסיף בהסכמה explicit routes / `handle: filesystem` לפני fallback.

## דפים דינמיים (מודעה / מתווך / משרד)

| שלב | מדיניות |
|-----|---------|
| **עכשיו (RC)** | רק SPA + `setPublicPageMeta` + sitemap מ-`public_*` ב-edge. אין HTML דינמי ב-dist לפרודקשן. |
| **לאחר אישור בעלים** | צינור נפרד: `NEXESTATE_DYNAMIC_SEO_MODE=production` + `NEXESTATE_DYNAMIC_SEO_PROJECT_REF=ynpdtbgmbunntckqmcaf` + `ALLOW_DYNAMIC_SEO_REMOTE=1` + anon מורשה, על **build נקי** — רק שורות מ-`public_*`. |
| **ביטול פרסום** | רשומה שלא ב-view לא נוצרת מחדש; קבצים ישנים לא נשמרים אם כל deploy מתחיל מ-`clean-dynamic-seo-dist` ואז generate אופציונלי. ללא generate דינמי בפרודקשן — אין קובץ סטטי מיושן למודעה שכבר לא ציבורית. |

## מקומי בלבד

`npm run build:dynamic-seo:local` — נתוני Supabase מקומי סינתטיים; **לא** לדחוף ל-Vercel.

## Sitemap

`public-sitemap` — רק נתיבים מורשים; אין drafts/CRM.