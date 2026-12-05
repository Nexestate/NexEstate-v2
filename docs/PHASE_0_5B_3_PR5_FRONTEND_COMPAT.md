# PR #5 — תאימות פרונטאנד (RPC signing)

## שימוש בפרונט (ענף PR-E)

- `fetchSigningLinkByRpc` → **קודם** `get_signing_link_public_by_token`, **אחר כך** fallback ל-`get_signing_link_by_token`
- Edge `get-signing-link` נשאר עדיפות ראשונה כרגיל

## מיגרציה PR-E

- מוסיפה `get_signing_link_public_by_token` (עמודות מצומצמות).
- **אין** `REVOKE` על `get_signing_link_by_token` עד לאחר פריסת מיגרציה + אימות פרונט.
- מחזקת `create_broker_signing_link` עם בדיקת גישה ל-`property_id`.

## לפני צמצום חשיפה בפרוד

1. Deploy Edge (ללא שינוי חובה) + apply מיגרציה ב-staging.
2. Deploy פרונט מ-PR-E (RPC ציבורי + fallback).
3. אימות E2E: token תקף / פג / חתום / נכס זר (**NOT TESTED** מקומית במלואו).
4. רק אז לשקול הגבלת `get_signing_link_by_token` ל-anon.

## בדיקות mock (לא E2E)

- ניתוח סטטי: שדות רגישים ב-public RPC מוגדרים במיגרציה — השוואה לטבלת `signing_links` בפרונט.