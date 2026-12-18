# חבילת הפעלה משותפת ומאובטחת — C1 / C2

**סטטוס:** HOLD · לא לפרוס · לא לפתוח webhook · לא לשלוח מייל  
**יעד יחיד:** `Nexestate/NexEstate-v2` · Supabase `ynpdtbgmbunntckqmcaf` · `https://nexestate.co`  
**תאריך:** 18.12.2026

## מצב נוכחי (חובה)

| פריט | מצב |
|------|------|
| C1 kill switch `support_reply_send_disabled` | **true** |
| C2 ingest kill switch | fail-closed / כבוי |
| PR #144 | פתוח · קוד allowlist · SQL הועבר ל-held |
| PR #149 | פתוח · תיקוני סקירה בקוד · Edge לא נפרס |
| מייל אמיתי / webhook | לא הופעל |

## מה הושלם בקוד

### C1 (#144)
- Allowlist נמענים בצד שרת בלבד.
- Fail-closed כשהרשימה חסרה, ריקה, או שיש שגיאת DB.
- תקציב שליחה ברירת מחדל: 1.
- גם אם ה-kill switch ייפתח, בלי allowlist אין שליחה.
- מיגרציית הדגלים **אינה** ב-`supabase/migrations/` — רק `migrations-held/`.

### C2 (#149)
- Replay/idempotency עמיד ב-DB; בלי טבלה → 503.
- אימות שולח fail-closed; חוסר הקשר → quarantine.
- Persist לפני הצלחה; כשל persist → 503.
- Kill switch קורא `support_runtime_flags`; שגיאת DB → ingest כבוי.
- תשובות מינימליות, בלי PII, בלי CORS `*`.
- סניטיזציית HTML, מגבלת גוף, מטא-דאטה בלבד לקבצים.
- Audit + התראת quarantine פנימית בלי PII.

## סדר הפעלה — רק אחרי אישור בעלים מרוכז

1. לאשר יעד `ynpdtbgmbunntckqmcaf`.
2. להחיל SQL held של C2 (`support_inbound_messages` + דגלי ingest) בסביבה מבוקרת.
3. להחיל SQL held של C1 allowlist (`support_reply_uat_max_sends=1`) בלי למלא נמען.
4. לפרוס Edge C2 עם kill switch כבוי. עדיין בלי webhook ציבורי.
5. בדיקות חתימה / replay / גודל / גישה לא מורשית מול Edge המקומי או staging.
6. רק אז webhook, ורק אם ingest נשאר כבוי עד UAT.
7. C1: לפרוס Edge allowlist **בלי** לפתוח kill switch.
8. בעלים מספק כתובת UAT אחת.
9. שליחת UAT יחידה, ואז החזרה מיידית של `support_reply_send_disabled=true`.

## אסור בלי אישור נפרד

- Edge deploy
- פתיחת webhook
- שינוי Secrets
- פתיחת kill switch
- שליחת מייל אמיתי
- החלת SQL על Production

## Rollback

- C1: `support_reply_send_disabled=true` מיד; undeploy Edge אם צריך.
- C2: כיבוי ingest; הסרת webhook; Edge יכול להישאר עם kill switch כבוי.
