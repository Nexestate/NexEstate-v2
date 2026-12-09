# NexEstate — Master Work Progress (Dec 2026)

עדכון שוטף. דוח מלא: `docs/SECTION_22_HANDOVER_DRAFT.md` (טיוטה — לא סיום).

## Baseline

- **main @** `9e00477` (PR #45 docs production readiness) · קודם `0fa5d05` (#44)
- **Production:** https://www.nexestate.co
- **Supabase prod ref:** `ynpdtbgmbunntckqmcaf` (שינוי DB רק באישור)
- **Vercel:** nexestate_v2 / nexus-d804

## שער אבטחה (דצמבר 2026)

| PR | ענף | SHA | סטטוס |
|----|------|-----|--------|
| #34 Role Guard | `security/pr7-profile-role-guard-ready` | `3b00fb7` | **READY** — `docs/PR34_DEPLOY_APPROVAL_PACKAGE.md` · **לא נפרס** |
| #35 notify-share | `security/pr3-notify-share-ready` | `7b79d5b` | **READY** — DB אחרי #34, Edge אחרי DB · harness 503 על main (#43) |
| #36 signing RPC | `security/pr5-signing-public-rpc-ready` | `9c4e2ce` | **READY** — תאם Frontend signing לפני פריסה |
| #37 מסמכים | `infra/pr6-tenant-documents-migration-ready` | `35e8a9f` + E2E מקומי | **LOCAL E2E PASS** — `docs/PR37_E2E_LOCAL_RESULTS_DEC2026.md` |

**Google OAuth E2E:** לא מאומת (מפורש בחבילת #34).

## פרסומים (ממוזגים)

| PR | תיאור | Merge SHA | Smoke פרוד |
|----|--------|-----------|------------|
| #10 | מע״מ גלובלי | `0a0c3c7` | NOT TESTED (דשבורד) |
| #11 | CRM שוכרים + ניגודיות UI | `834ad10` | NOT TESTED |
| #12 | דשבורד BI, workspace שוכר, כרטיסי נכס | `4a8d3e1` | NOT TESTED |
| #13 | ניווט, ErrorBoundary, דוחות/תשלומים | `0815165` | NOT TESTED |
| #14 | יחידות KPI + כרטיסים | `ac1e78d` | NOT TESTED |
| #15 | חוזים, כספת מסמכים, DS | `d60ecba` | NOT TESTED |
| #16 | מטריקות + UI QA | `0ece2db` | NOT TESTED |
| #17 | Sticky nav + הדר קומפקטי | `366fa04` | NOT TESTED |
| #18 | BrokerHome hero, חידוש חוזים, lazy routes | `f70a161` | NOT TESTED |
| #19 | Nested sticky nav + tab active + renewal policy | `a3eaa26` | NOT TESTED (UX: כפילות sticky — מתוקן ב־#20) |
| #20 | ניווט נכס: חוזים בלשונית ראשית; ביטול תפריט משני; sticky policy | `8445e27` | NOT TESTED |
| #21 | Draft — RPC migration prep בלבד | `894f5ac` | N/A (לא לפרוד) |
| #22 | Lazy broker routes + EntityDetailModal; DS sections | `0638366` | NOT TESTED |
| #23 | IA ניווט — צד ללא כפילות; יחידות ב־property tab | `1476329` | prod PASS; דשבורד NOT TESTED |
| #24 | BrokerWorkspaceShell + ManagedPaymentsSection + Playwright QA | `3b06ede` | Vercel PASS |
| #25 | CRM shell (לידים/משימות) | `7fda9c2` | Vercel PASS |
| #26 | Property-centric IA + marketing split | `4cdf2e5` | Vercel PASS; e2e 5→11 (ב-#27) |
| #27 | Marketing intent (`featured`) + QA + DS touches | `4557e73` | Vercel PASS |
| #29 | Sidebar property subtree, הסכמים בתפריט, דוחות מסוננים, KPI לחיצים, טיוטת פרסום יחידה (QA) | `d2b7d72` | Vercel PASS · e2e 15 |
| #30 | KPI drill-down בכל המודולים + `listFilterEngine` | `c515aba` | Vercel PASS · e2e 17 / vitest 74 |
| #31 | לידים/משימות KPI, demo prop-3, Playwright רזולוציות | `68c1164` | Vercel PASS · vitest 76 · e2e 144 |
| #32 | אבטחה Vitest, מיגרציות DRAFT, Demo banner, owner checklist | (branch) | vitest 91 |
| #28 | **Draft** marketing_listings + service + RLS sketch | `fa6ffa7` | לא לפרוד |
| — | `vitest/config` | `afafcbe` | — |

פירוט smoke: `docs/PRODUCTION_SMOKE_PR11-14.md`

## QA פרודקשן (בעל מערכת)

- `docs/PRODUCTION_QA_FINDINGS_DEC2026.md` — ממצאים P0/P1
- PR #16: מטריקות מרכזיות, חידוש בטוח, UI

## אימות פרודקשן (סבב זה)

| בדיקה | תוצאה |
|--------|--------|
| PR #23 merged → `main` @ `1476329` | **PASS** (GitHub main) |
| PR #23 Production deploy (Vercel) | **PASS** (deployment completed) |
| אתר ציבורי + login טעינה | PASS (ללא auth) |
| Bundle ראשי אחרי שינויי #24 מקומי | ~808KB (gzip ~222KB) — ללא רגרסיה |
| Lazy chunks ב-build | PASS (נפרדים ב-dist) |
| דשבורד / sticky / VAT ידני בפרוד | **NOT TESTED** (אין גישה מחוברת בסבב) |
| QA מקומי Playwright | PASS — ניווט, theme, subnav, screenshot בסיס |

## חידוש חוזים

- `createRenewalLease` + `leaseRenewalPolicy` — ללא סגירה מוקדמת בעתיד, `is_active:false` לטיוטה, בדיקת כפילות יחידה, rollback אם סגירה נכשלת.
- **כתיבת חידוש בפרוד:** מושבתת כברירת מחדל (`leaseRenewalWrite` / `VITE_ENABLE_LEASE_RENEWAL`) עד RPC; UI אזהרה ב־`LeaseRenewalModal`.
- **RPC prep:** Draft PR #21 (`prep/lease-renewal-rpc-migration`) — **לא בפריסת UI / לא הוחל בפרוד** ללא אישור.
- **הפעלה אוטומטית ביום התחלה:** עדיין חסר (stub `activate_due_scheduled_leases`).

## ניווט / IA (`docs/NAVIGATION_IA_AUDIT.md`)

- נכס: `סקירה | יחידות | שוכרים | חוזים | תחזוקה | פעילות` — subnav דביק יחיד.
- צד: רשימת נכסים **בלי** תת-שוכרים/יחידות; `brokerGlobalNav` ל-active גלובלי.
- יחידות בנכס: `?tab=units` + `ManagedUnitsSection` (לא `/units?property=`).
- כותרת הדר: שם נכס + subtitle בהקשר נכס.

## בעבודה (הבא)

- שדרוג ויזואלי: workspace נכס, יחידות, דוחות, תשלומים, CRM, הגדרות (DS מלא)
- Admin / Buyer dashboards
- כספת מסמכים + CRM משימות — עומק פונקציונלי
- אתר ציבורי
- Admin/Buyer נתונים אמיתיים
- ביצועים (code-split)
- QA מחובר בפרוד (דורש חשבון בעלים)

## שלבי Master Task

| שלב | סטטוס | הערות |
|-----|--------|--------|
| A אבטחה #3–#7 | IN_PROGRESS | #3 Vercel PASS; תוכנית ב־`SECURITY_DEPLOY_PLAN_PR3-7.md` |
| B Schema/Storage | BLOCKED / PREP | אין שינוי פרוד ללא אישור |
| C שוכרים | PARTIAL | workspace tabs #12 |
| D מע״מ מפורש | PREP | ללא migration |
| E נכסים/יחידות | PARTIAL | כרטיסים #12–#14; hero נכס #15 |
| F חוזים | IN_PROGRESS | מסך ייעודי + חידוש #15 |
| G פיננסי/דוחות | PARTIAL | #13 |
| H דשבורד BI | PARTIAL | #12–#13 |
| I מסמכים/חתימות | PARTIAL | כספת UI #15; הסכמים קיים |
| J CRM | PARTIAL | Leads/Tasks |
| K Admin/Buyer | NOT_STARTED | |
| L UI/UX / DS | IN_PROGRESS | DESIGN_SYSTEM, sidebar, sections |
| M מובייל | PARTIAL | bottom nav |
| N אתר ציבורי | NOT_STARTED | |
| O שגיאות | STARTED | ErrorBoundary |
| P ביצועים | IN_PROGRESS | לפני: main ~963KB → אחרי split #22: main ~809KB (−154KB) |
| Q QA | PARTIAL | Vitest 47; פרוד דשבורד NOT TESTED |

## QA אחרון (מקומי)

| בדיקה | תוצאה |
|--------|--------|
| Vitest | PASS ~92 (main היסטורי) |
| Playwright כספת (#37) `LOCAL_E2E_SUPABASE=1` | **PASS 5/5** |
| notify-share harness (#35) | PASS 503 (main #43, ללא rerun אלא אם שינוי קוד) |
| Build + preview local E2E | PASS (`build-local-e2e.mjs`) |
| Production smoke דשבורד | **NOT TESTED** |

## Draft עסקי (לא מוכן לפרוד)

| PR | נושא | חסר עיקרי |
|----|------|-----------|
| #21 | חידוש חוזים | `activate_due_scheduled_leases` אמיתי, Playwright UI→DB מלא |
| #28 | פרסום יחידות | דף ציבורי, גלריה, Playwright מלא, ללא demo path |