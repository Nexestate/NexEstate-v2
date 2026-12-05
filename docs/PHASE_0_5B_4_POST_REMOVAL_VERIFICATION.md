# Phase 0.5B.4 — אימות READ-ONLY אחרי הסרת Edge זרות

**תאריך:** 5 בדצמבר 2026  
**Project ref:** `ynpdtbgmbunntckqmcaf` (אומת ב-URL ובבדיקות HTTP)  
**בוצע ידנית:** מחיקת `admin-api`, `icount-webhook` ב-Dashboard NexEstate · Secrets ללא שינוי

## Edge Functions (HTTP POST ריק, ללא JWT)

| Slug | סטטוס | פרשנות |
|------|--------|---------|
| `admin-api` | **404** | **הוסר** |
| `icount-webhook` | **404** | **הוסר** |
| `notify-share` | **401** | **פעיל** — דורש JWT |
| `admin-import-deals` | **401** | **פעיל** — דורש JWT |

## Auth / API

| בדיקה | תוצאה |
|--------|--------|
| `GET /auth/v1/settings` + `apikey` (anon) | **200** |
| `https://nexestate.co` | **200** — SPA נטען |
| REST `profiles` / `properties` עם anon בלבד | **401/42501** — API חי; גישה לפי מדיניות (צפוי ללא session) |

> MCP `supabase-nexestate` לא זמין בסשן זה — אימות Edge בוצע ב-probe ציבורי בלבד.

## Git / פריסה

| פריט | מצב |
|------|-----|
| `origin/main` HEAD | `ecff311` — על GitHub |
| תוכן commit | תיעוד בלבד (secrets + חקירה) |
| Bundle פרוד (`nexestate.co`) | `index-CublsPsA.js` — ללא צורך בשינוי אפליקציה לעומת `ecff311` |

## Secrets

לפי אישור: `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `APP_URL` — **ללא שינוי**.

## המשך 0.5B.4

מיגרציית `profiles.role` (PR #4) על branch `phase-0.5b.4/post-removal-verification-and-pr4` — יישום **רק** בסביבת staging מקומית/מבודדת לפני merge.