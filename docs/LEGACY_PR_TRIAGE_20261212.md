# טריאז׳ PRs ישנים (12.12.2026)

**שיטה:** קריאה בלבד.
- השוואת קבצי המפתח של כל PR (מיגרציות, Edge Functions, `src/`, בדיקות) מול `origin/main`.
- בדיקה מול `supabase_migrations.schema_migrations` בפרודקשן (`ynpdtbgmbunntckqmcaf`).
- **לא** בוצעו מיזוג, סגירה או מחיקת ענפים. ההמלצות דורשות אישור הבעלים.

| PR | נושא | מצב | ראיה | המלצה |
|----|------|-----|------|-------|
| #3 (טיוטה) | הקשחת `notify-share` (PR-B) | הוחלף | 7/8 קבצים ב-main; המיגרציה `20261205160000_notify_share_delivery_guard` הוחלה בפרודקשן (ב-#35, בשם אחר מ-#3) | לסגור |
| #35 | הקשחת `notify-share` | נקלט | הפונקציה והמיגרציה ב-main ובפרודקשן; חסרה רק בדיקת אינטגרציה `notifyShareDeploy.integration.test.ts` | לסגור; להעביר את הבדיקה אם רלוונטית |
| #4 (טיוטה), #7 (טיוטה) | Guard לתפקיד ב-`profiles` (staging) | הוחלף | `20261208150000_profiles_role_guard` ב-main ובפרודקשן; הטריגר `profiles_prevent_role_self_escalation` פעיל | לסגור |
| #34 | Guard לתפקיד ב-`profiles` | נקלט | המיגרציה ב-main ובפרודקשן | לסגור |
| #5 (טיוטה) | הקשחת RPC חתימה (PR-E) | הוחלף | הוחלף ב-`20261208160000_rpc_signing_public_minimal` (פרודקשן) | לסגור |
| #36 | RPC חתימה ציבורי | נקלט | המיגרציה ב-main ובפרודקשן; חסרה `e2e/signing-public.spec.ts` | לסגור; לשקול להעביר את הבדיקה |
| #6 (טיוטה) | `BASELINE_PENDING.md` | מיושן | מסמך הכנה בלבד | לסגור |
| #49 | RLS: קריאה אנונימית רק למודעות מוצגות | נקלט | `20261209130000_public_properties_featured_rls` בפרודקשן; המדיניות «Anyone can view published marketing properties» פעילה | לסגור |
| #37 | מיגרציית מסמכי שוכרים | נקלט | `tenant_document_files` בפרודקשן; 7/9 קבצים ב-main; חסרות שתי בדיקות `documents-vault-*` | לסגור; לשקול להעביר בדיקות |
| #28 (טיוטה) | מודעות שיווק (גרסה מוקדמת) | הוחלף | הוחלף ב-Phase 10: `marketing_listings*` בפרודקשן ורכיבים אחרים ב-main | לסגור |
| #50 (טיוטה) | הודעות לשוכרים + כרטיס שוכר | נקלט חלקית | המיגרציות `tenant_messaging`, `tenant_card_shares` בפרודקשן; ב-main יש `TenantMessageModal` ו-`tenantCardShareService`, אך לא `TenantMessageHistory`, `TenantTasksPanel`, `TenantCardSnapshotView`; חסרות 2 בדיקות | **לבדוק:** האם היסטוריית הודעות ותצוגת כרטיס נדרשות. אחרת לסגור |
| #21 (טיוטה) | חידוש חוזה אטומי | נקלט חלקית | `20261207120500_lease_renewal_rpc_prep` בפרודקשן; ב-main יש `leaseRenewalWrite.ts`. חסרים `LeaseAgreementStatus.tsx` ו-`DRAFT_20261209200000_lease_renewal_signing.sql` | **לבדוק:** חיבור חידוש לחתימה דיגיטלית (טיוטה) |
| #51 (טיוטה) | PDF עברי + פיצול סטטוס חתימה/PDF | נקלט חלקית | ב-main יש תמיכה בגופן עברי (`_shared/hebrew-font-b64.ts`); חסרה `DRAFT_20261209130000_signing_pdf_status.sql` | **לבדוק:** פיצול הסטטוס עדיין לא קיים |
| #54 (טיוטה) | מסמך סטטוס גלים 2–5 | מיושן | הוחלף ב-`PHASE10_MARKETING_AI_MASTER_PLAN.md` ובמסמך הביקורת | לסגור |

## סיכום

- **11 לסגירה** (נקלטו או הוחלפו).
- **3 לבדיקה** (#50, #21, #51): בכל אחד נותרה עבודה שלא נקלטה. שתיים מהן מיגרציות טיוטה שלא הוחלו.
- אין PR ישן שמכיל תיקון אבטחה שלא הוחל בפרודקשן.
- כל ה-PRs חוץ מ-#4, #5, #6 מתנגשים עם main. אין לנסות למזג אותם כפי שהם.
