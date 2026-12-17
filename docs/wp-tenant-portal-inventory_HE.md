# WP-OPS — פורטל שוכר (Inventory + MVP)

**ענף:** `feature/wp-tenant-portal-mvp` · **סטטוס:** DEVELOPMENT (MVP read-only)  
**דגל:** `VITE_ENABLE_TENANT_PORTAL` או מצב דמו (`VITE_QA_DEMO` / אין מפתחות Supabase)

## קיים

| יכולת | מיקום | הערה |
|--------|--------|------|
| הודעות לשוכר (מנהל) | `tenantMessaging` · `send-tenant-messages` Edge | מייל שוכר כבוי ב-UI (`isTenantOutboundEmailUiEnabled`) |
| מסמכים | `TenantDocumentsPanel` · bucket `tenant-documents` | דגל `VITE_ENABLE_TENANT_DOCUMENTS` |
| שיתוף כרטיס | `isTenantSecureShareEnabled` | RPC נפרד |
| נתיב `/tenant` | — | **לא היה** לפני ענף זה |

## MVP בענף

- `/tenant/portal` — תצוגה לקריאה בלבד, נתוני דמו + יומן הודעות מקומי (`readMessageLog`).
- אין שליחת מייל · אין העלאות · אין כתיבה ל-DB.

## פערים

- זיהוי שוכר אמיתי (Auth role / invite) · RLS ייעודי.
- סנכרון הודעות מ-`notifications` / Edge.
- אינטגרציה עם תשלומים וחתימות דיגיטליות לשוכר.