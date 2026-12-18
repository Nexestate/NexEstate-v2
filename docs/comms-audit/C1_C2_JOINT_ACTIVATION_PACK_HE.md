# חבילת הפעלה משותפת ומאובטחת — C1 / C2

**סטטוס:** HOLD · לא לפרוס · לא לפתוח webhook · לא לשלוח מייל  
**יעד יחיד:** `Nexestate/NexEstate-v2` · Supabase `ynpdtbgmbunntckqmcaf` · `https://nexestate.co`  
**תאריך:** 18.12.2026

ראו גם ענפי ההחזקה: PR [#144](https://github.com/Nexestate/NexEstate-v2/pull/144) ו-PR [#149](https://github.com/Nexestate/NexEstate-v2/pull/149).

## מצב נוכחי (חובה)

| פריט | מצב |
|------|------|
| C1 kill switch `support_reply_send_disabled` | **true** |
| C2 ingest kill switch | fail-closed / כבוי |
| PR #144 | פתוח · allowlist · SQL held |
| PR #149 | פתוח · תיקוני סקירה בקוד · Edge לא נפרס |
| מייל אמיתי / webhook | לא הופעל |

## סדר הפעלה — רק אחרי אישור בעלים מרוכז

1. לאשר יעד `ynpdtbgmbunntckqmcaf`.
2. להחיל SQL held של C2.
3. להחיל SQL held של C1 allowlist בלי למלא נמען.
4. לפרוס Edge C2 עם ingest כבוי, בלי webhook ציבורי.
5. בדיקות חתימה / replay / גודל / גישה לא מורשית.
6. webhook רק אם ingest נשאר כבוי עד UAT.
7. לפרוס Edge C1 **בלי** לפתוח kill switch.
8. בעלים מספק כתובת UAT אחת.
9. שליחה יחידה והחזרה מיידית של kill switch ל-true.

## אסור בלי אישור נפרד

Edge deploy · webhook · Secrets · פתיחת kill switch · מייל אמיתי · SQL על Production.
