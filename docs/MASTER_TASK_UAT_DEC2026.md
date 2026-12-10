# Master Task — Production UAT (Dec 2026)

_Last updated: P0 finance prod hotfix (20261210100000) — Dec 10 2026_

## P0 — טעינת כספים בפרוד (תוקן)

| | |
|---|---|
| **שורש** | טבלאות Finance Phase B נוצרו עם RLS אך **ללא `GRANT SELECT`** ל-`authenticated`. תצוגות `security_invoker` (`finance_*_balances`) נכשלו ב-PostgREST עם **42501 permission denied** (למשל `billing_charges`). |
| **קוד מקורי** | Postgres `42501` / הודעת PostgREST: `permission denied for table billing_charges` |
| **תיקון DB** | מיגרציה `20261210100000_finance_authenticated_grants.sql` — GRANTים ממוקדים לטבלאות הכספים + `lease_payments` SELECT; הוחל ב-`ynpdtbgmbunntckqmcaf`. |
| **Frontend** | KPI ללא ₪0 מטעה בכשלון; `FinancePanelError` + ניסיון חוזר; הודעות 42501/42P01 בעברית; אבחון למנהל. |
| **PR** | [#60](https://github.com/Nexestate/NexEstate-v2/pull/60) מוזג ל-`main` (`980334f` merge commit chain). DB grants הוחלו לפני מיזוג; Frontend ב-Vercel Production לאחר merge. |
| **בדיקות RLS** | `local-finance-ledger.mjs` **54/54**; `local-finance-shares-rls.mjs` **11/11** (שותף view — ללא כתיבה; מדיניות קריאה לשותף עדיין לא מורחבת ב-RLS פיננסי). |
| **מע״מ** | שורש כשל `vat_*`: RPC ישן 4-פרמטרים (`p_rent_includes_vat`) בלוקאל; פרוד כבר 3-פרמטרים. מיגרציה `20261210120000` idempotent + בדיקת `vat_lease_gross_no_double_vat`. |
| **היסטוריית מיגרציה** | רק `20261210100000` נוסף אחרי `20261209233300` בפרוד (ראו `scripts/finance-prod-migration-verify.sql`). |

## Release #59 (`942f05d`)

KPI rollout, ManagedPropertyCreateWizard, טיוטות הסכם בשרת — פריסת Vercel לאמת SHA בנפרד.

## Release #58 (`e6b861c` → merge SHA TBD)

## Release #58 (`e6b861c` → merge SHA TBD)

### 1. שליחת הסכם במייל

| | |
|---|---|
| **שורש** | `send-email` לא deployed; Frontend קרא ל-endpoint חסר → `Failed to fetch`. |
| **פתרון** | `send-signing-link` (JWT, broker, `sent_at` rate limit 60s, עדכון status, Resend errors בעברית). **לא** נדרש `send-email` לזרימת תיווך אחרי המעבר. |
| **Edge deployed** | `send-signing-link`, `get-signing-link` על `ynpdtbgmbunntckqmcaf` (דרך `scripts/invoke-supabase-deploy.mjs`). |
| **Secrets** | `RESEND_API_KEY` + `RESEND_FROM_EMAIL` — **קיימים** (נבדק ב-`scripts/check-resend-secrets.mjs`, ללא חשיפת ערכים). |
| **Frontend** | ממוזג עם PR #58; Vercel Production אחרי merge. |
| **QA מייל** | אין שליחה ללקוחות אמיתיים; WhatsApp + העתקה נשארים. |

### 2. שיווק יחידות

| | |
|---|---|
| **Production DB** | `marketing_listings` + RLS; שמירה ב-`marketingListingService` + מודל. |
| **UI→DB local** | `scripts/e2e-marketing-listings-local.mjs` — **4/4 PASS**. |
| **Playwright** | דמו QA (localStorage); מובייל: כרטיס שיווק + פרטי יחידה; טבלה רחבה skipped במובייל. |
| **חסר** | Playwright מחובר ל-Supabase local ב-CI; פרסום/ליד ציבורי ב-E2E. |

### 3. Finance + Renewal GO

ראה `docs/FINANCE_RENEWAL_GO_DEC2026.md` — **17/17** — המלצה להפעיל שני דגלי Vercel יחד + redeploy.

### 4. הסכמי תיווך

| מימוש | טיוטה localStorage באשף; שלבים + CRM + עמלה + מע״מ; WhatsApp. |
| **חסר** | היסטוריה/PDF status columns ב-UI; התאמת PDF לכל סוג עסקה. |

### 5. KPI

| מימוש | `StatCard` אחיד; יחידות + הסכמים + לידים (חלקי) + `kpiDrillDown`. |
| **חסר** | אודיט מלא: תשלומים, Admin, דוחות, שוכרים, חוזים. |

### 6. נכס מנוהל מתקדם

**לא הושלם** — `PropertyFormModal` בסיסי; אשף 6 שלבים בסבב הבא.

## בדיקות לפני/אחרי merge

- Vitest: **129/129**
- Build: OK
- Playwright: desktop + mobile-430 (KPI + marketing)
- Deploy CLI: `verify-supabase-deploy-access.mjs` PASS

## פריסה מומלצת

1. **Edge** (בוצע): `send-signing-link`, `get-signing-link`
2. **Merge PR #58** → Vercel frontend
3. **UAT חי**: שליחת הסכם (מייל QA פנימי), שמירת מודעת יחידה ב-DB
4. **Finance flags** על Vercel לפי GO doc