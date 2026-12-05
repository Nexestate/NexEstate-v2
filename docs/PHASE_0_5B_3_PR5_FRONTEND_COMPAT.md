# PR #5 — תאימות פרונטאנד (RPC signing)

## שימוש נוכחי בפרונט

- `src/lib/services/signingService.ts` → `get_signing_link_by_token`
- `src/hooks/useSigningLinks.ts` → אותו RPC

## מיגרציה PR-E

- מוסיפה `get_signing_link_public_by_token` (עמודות מצומצמות).
- **אין** `REVOKE` על `get_signing_link_by_token` — פרונט ממשיך לעבוד ללא שינוי.
- מחזקת `create_broker_signing_link` עם בדיקת גישה ל-`property_id`.

## לפני צמצום חשיפה בפרוד

1. Merge PR-E + apply staging.
2. עדכון פרונט ל-RPC הציבורי (PR עתידי קטן).
3. אימות E2E: token תקף / פג / חתום / נכס זר.
4. רק אז לשקול הגבלת `get_signing_link_by_token` ל-anon.

## בדיקות mock (לא E2E)

- ניתוח סטטי: שדות רגישים ב-public RPC מוגדרים במיגרציה — השוואה לטבלת `signing_links` בפרונט.