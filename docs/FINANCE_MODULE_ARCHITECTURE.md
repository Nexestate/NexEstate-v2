# מודול פיננסי — Finance Phase A (ארכיטקטורה ומיפוי)

**Baseline:** `main` @ `1371a2a` · **סטטוס:** Phase A — mapping complete; Phase B — draft schema + local apply pending

## מצב קיים (schema + אפליקציה)

| ישות | טבלה/שירות | שימוש היום | פערים עיקריים |
|------|------------|------------|----------------|
| חוזה | `leases` | שכ״ד, מע״מ (`include_vat`, `vat_rate`), ימי תשלום, שדות צ׳קים בסיסיים (`check_amount`, `total_checks`…) | אין הפרדה חיוב/תקבול; אין כרטסת שוכר מלאה |
| תשלום | `lease_payments` | סכום, תאריך, `payment_method`, `payment_status`, אסמכתה | ממופה ל-`payment_receipts` דרך `legacy_lease_payment_id` (additive) |
| שוכר / נכס | `tenants`, `properties`, `property_units` | CRM ו-workspace | אין אמצעי תשלום לשוכר |
| דוחות | `ReportsPage`, `brokerMetrics`, `ManagedPaymentsSection` | KPI והצגת תשלומים | אין חיובים נלווים, מונים, סליקה |
| מע״מ תצוגה | `rentVat.ts`, `leaseRentDisplay` | הצגה בלבד — לא חיובים מרובי שיעור | לא להחיל שיעור אחיד על שירותים |

## עקרונות (מפרט המאסטר)

1. **חיוב ≠ תשלום** — ישויות נפרדות: תבנית חיוב → חיוב לתקופה → תקבול → התאמה.
2. **תאימות לאחור** — `lease_payments` ו-`leases.monthly_rent` נשמרים; הרחבה additive בלבד עד אישור מיגרציה.
3. **אין סליקה/חשבוניות אמיתיות** ב-QA; Mock provider ב-Phase E.
4. **Audit trail** — ביטולים כרשומות חדשות, לא דריסה.

## טבלאות מוצעות (Draft — לא בפרוד)

| # | שם עבודה | תפקיד |
|---|----------|--------|
| 1 | `charge_catalog_items` | קטלוג שירותים (ארנונה, חניה, …) |
| 2 | `billing_charges` | חיוב לתקופה (שוכר, חוזה, יחידה, מע״מ, תדירות) |
| 3 | `payment_instruments` | אמצעי תשלום (הפקדה, הו״ק, צ׳ק — מטא-דאטה בלבד) |
| 4 | `checks` | מחזור חיי צ׳ק |
| 5 | `payment_receipts` | תקבול בפועל |
| 6 | `payment_allocations` | קשר תקבול↔חיוב |
| 7 | `meter_readings` | מונים וצריכה (Phase D) |
| 8 | `financial_audit_log` | שינויי התאמה/זיכוי |

מיגרציית טיוטה: `supabase/draft/sql/20261209160000_finance_phase_b_core.sql` (local only עד אישור).

## מיפוי מונחים (מדויק)

| מושג | ישות DB (חדש / קיים) | הערה |
|------|---------------------|------|
| חיוב | `billing_charges` | לא שווה ל-`lease_payments`; סטטוס `open` / `paid` |
| תקבול | `payment_receipts` | כסף שהתקבל בפועל; לא צ'ek עתידי לא מפורע |
| התאמה | `payment_allocations` | N:M תקבול↔חיוב |
| אמצעי תשלום | `payment_instruments` + `leases.payment_method` (legacy) | מטא-דאטה בלבד |
| צ'ק | `checks` | מחזור: received → deposited → cleared / bounced |
| הוראת קבע | `standing_orders` | `documented` ידני vs `active_integration` |
| יתרה | נגזרת | סכום חיובים פתוחים − הקצאות פעילות |
| זיכוי/החזר | `payment_receipts.status=refunded` + חיוב שלילי/void | audit ב-`financial_audit_log` |
| מסמך חשבונאי | כספת + `AccountingProvider` | לא PDF פנימי כמסמך מס |
| ישות מקבלת תשלום | `billing_charges.payee_entity` / נכס | |
| ישות מנפיקה | חיבור אינטגרציה לפי `businessEntityId` | ראה `docs/INTEGRATIONS_PROVIDER_MATRIX.md` |

## שלבים

| Phase | תוכן | סטטוס |
|-------|------|--------|
| A | Audit, ארכיטקטורה, תאימות לאחור | **Done** (מיפוי + טיוטת SQL) |
| B | אמצעי תשלום, צ׳קים, חיובים נלווים, התאמות | **Developed locally + tested** (Draft SQL, לא בפרוד; flag כבוי) |
| C | Tenant Financial tab + מודול נכס | **Partial** — טאב «כספים» בכרטיס שוכר (מקומי); מודול נכס Not Started |
| D | מונים | Not Started |
| E | Payment/Accounting abstractions + Mock | Not Started |
| F | פריסה ואינטגרציות אמיתיות | Blocked (אישור) |

## Phase B — שירותים (Wave 4, Dec 2026)

ענף `feat/finance-ledger-local`. טיוטת SQL: `supabase/draft/sql/20261209210000_finance_phase_b_services.sql` (אחרי `20261209160000_finance_phase_b_core.sql`). **לא הוחל על `ynpdtbgmbunntckqmcaf`.**

פערים שנסגרו בטיוטת ה-core:

- RLS: ל-5 טבלאות (catalog, instruments, checks, standing_orders, audit) היה RLS ללא Policy — נוספו policies בהיקף מנהל + אדמין (קריאה).
- `payment_allocations`: ה-policy בדק רק את בעל התקבול → אפשר היה לשייך לחיוב של מנהל אחר. כתיבה ישירה בוטלה; שיוך רק דרך RPC עם נעילת חיוב, בדיקת יתרה ובדיקת שוכר.
- Trigger `finance_assert_refs`: כל tenant/lease/property/unit/instrument חייב להיות של אותו מנהל; `manager_id` אינו ניתן לשינוי.
- `payment_receipts`: כתיבה ישירה בוטלה (תקבולים רק דרך RPC, עם idempotency key ייחודי למנהל).
- `financial_audit_log`: Trigger על חיובים/תקבולים/צ׳קים/הוראות קבע/אמצעים; קריאה בלבד ללקוח.

כללי ספר החשבונות:

| מונח | מימוש |
|------|--------|
| חיוב | `billing_charges.amount` = **סכום לתשלום (כולל מע״מ אם חל)**; `amount_basis` שומר איך הוזן |
| תקבול בפועל | `payment_receipts` (`receipt_type='payment'`) |
| תשלום צפוי | `checks` (עד פירעון), `standing_orders` (`documented` — ללא חיוב אמיתי) |
| פיקדון | `receipt_type='security_deposit'` — לא משויך לחיובים, לא מקטין חוב |
| תשלום ישיר לספק | `receipt_type='direct_to_vendor'` |
| חוב | יתרת חיובים שמועדם עבר (`finance_tenant_balances.debt_amount`) |
| זיכוי | יתרת תקבול לא משויכת (`credit_amount`) |
| ביטול | `finance_void_receipt` (סיבה חובה) — החיובים נפתחים מחדש, ההיסטוריה ב-audit |

RPCs: `finance_record_receipt`, `finance_allocate_receipt`, `finance_void_receipt`, `finance_generate_rent_charges(lease, from, to, rent_includes_vat)`.
ל-`leases` אין שדה «שכ״ד כולל מע״מ», ולכן בחוזה עם מע״מ ה-RPC דורש תשובה מפורשת — אין ניחוש. חודש שכבר חויב לא נוצר שוב (unique index).

UI: `src/components/finance/` — `TenantFinancePanel` (טאב «כספים» בכרטיס שוכר, `VITE_ENABLE_FINANCE_LEDGER`), `RecordReceiptModal` (כל אמצעי התשלום, שיוך אוטומטי ישן-קודם, ניתן לעריכה), `AddChargeModal` (קטגוריה, תדירות, מע״מ net/gross, לטובת). צ׳ק נרשם כתשלום צפוי והופך לתקבול רק ב«נפרע» (מפתח idempotency `check-cleared-<id>`).

## בדיקות

| סוג | קובץ | תוצאה |
|-----|------|--------|
| SQL/RLS (Supabase Local) | `scripts/local-finance-ledger.mjs` | 44/44 PASS |
| Vitest | `src/lib/finance/ledger.test.ts` | 10/10 PASS (סוויטה מלאה 112/112) |
| Playwright UI→DB | `e2e-localdb/finance-ledger.spec.ts` | 3/3 PASS |

נבדק: חלקי/מלא, שיוך-יתר, שיוך מעל תקבול, rollback, כפל שמירה (double click), צ׳ק → הופקד → נפרע פעם אחת, retry לא יוצר תקבול שני, זיכוי ושיוך מאוחר, פיקדון, ביטול, בידוד מנהלים, anon, audit בלתי ניתן למחיקה, שכ״ד בחוזה לא משתנה.

פתוח (נקודת המשך): ממשק הוראות קבע ואמצעי תשלום; קטלוג חיובים; חיובים ברמת נכס/יחידה ללא שוכר (DB תומך, UI לא); העתקת חיובים נלווים בחידוש חוזה (#21); מיגרציה מ-`lease_payments`; מע״מ היסטורי לפי תאריך.