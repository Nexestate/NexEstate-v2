# סרטוני שיווק — אבטחה, Signed URLs ו-unpublish

## מכסות

| רמה | ברירת מחדל | אכיפה |
|-----|------------|--------|
| לסרטון | 30MB | Storage bucket + DB trigger |
| למודעה | 3 סרטונים | DB trigger + UI |
| לחשבון מתווך | 150MB (`profiles.marketing_video_account_max_bytes`) | DB trigger (סכום `file_size_bytes` על מודעות `created_by`) |

העלאות מקבילות נחסמות בטריגר INSERT; אין עקיפה רק דרך ה-UI.

## Signed URLs

- TTL: **1800 שניות** (~30 דקות).
- **חלון חשיפה:** כל מי שקיבל קישור חתום בתוקף יכול להוריד/לנגן עד לפקיעה — גם אחרי `pause` אם הקישור הונפק לפני השינוי.
- **אין ביטול מרכזי** לקישורים שכבר הונפקו (ללא CDN בתשלום). מניעת גישה חדשה: שינוי `lifecycle` → מדיניות Storage חוסמת יצירת signed URL חדש; הפסקת autoplay ציבורי.
- **אין שימוש ב-`property-images` legacy** לסרטונים.

## מחזור חיים

| סטטוס מודעה | גלריה / Reels | Storage פרטי | revoke |
|-------------|---------------|--------------|--------|
| `published` | גלוי | נשמר | — |
| `paused` / `draft` | מוסתר | **נשמר** | לא |
| `removed` | מוסתר | נמחק (`revoke_marketing_listing_videos`) | כן |

## בדיקות מומלצות

`node scripts/local-marketing-video-security.mjs` (local stack).