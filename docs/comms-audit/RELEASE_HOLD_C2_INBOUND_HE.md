# Release Hold — WP-C2 Inbound Email (PR #149)

**סטטוס:** HOLD — לא למזוג ל־`main` ללא אישור בעלים מרוכז.  
**יעד:** `ynpdtbgmbunntckqmcaf` · אין DNS / Webhook / Secrets / Edge deploy בפרוד.

## למה Hold
- Edge Function `support-inbound-email` עם `verify_jwt=false` (חתימת Svix חובה לפני עיבוד).
- שטח webhook ציבורי — גם עם kill-switch כבוי כברירת מחדל.
- Migration held בלבד — לא להחיל.

## מה כבר קיים בענף
- אימות חתימה fail-closed · replay · loop · thread/sender · HTML sanitize · attachments metadata-only · audit hooks · ingest kill-switch.
- בדיקות יחידה מקומיות · סקריפט HTTP מקומי (ללא prod).

## חבילת אישור נדרשת
1. Diff מול `main` + רשימת קבצי Edge/`config.toml`.
2. תוצאות vitest `src/lib/supportInbound` + local Edge HTTP (אם רץ).
3. תוכנית: Secrets (`RESEND_WEBHOOK_SIGNING_SECRET`) · DNS · webhook URL · Edge deploy · kill-switch נשאר true עד UAT.
4. Rollback: undeploy function / disable webhook / leave kill-switch on.
5. השפעה: אין שליחת מיילים; רק קליטת inbound אחרי הפעלה.

## מגבלות שנשארות
PR #144 לא פרוס · C1 kill switch true · 62000 לא · #118 ללא שינוי · Video Studio OFF.
