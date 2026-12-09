# מודול פיננסי — Finance Phase A (ארכיטקטורה ומיפוי)

**Baseline:** `main` @ `5684b90` · **סטטוס:** Phase A — In Development (תיעוד + תכנון סכימה Draft)

## מצב קיים (schema + אפליקציה)

| ישות | טבלה/שירות | שימוש היום | פערים עיקריים |
|------|------------|------------|----------------|
| חוזה | `leases` | שכ״ד, מע״מ (`include_vat`, `vat_rate`), ימי תשלום, שדות צ׳קים בסיסיים (`check_amount`, `total_checks`…) | אין הפרדה חיוב/תקבול; אין כרטסת שוכר מלאה |
| תשלום | `lease_payments` | סכום, תאריך, `payment_status`, אסמכתה | אין התאמה לחיובים מרובים; אין צ׳קים כישות נפרדת |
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

מיגרציות ייכתבו תחת `supabase/draft/` עד אישור Finance Phase B.

## שלבים

| Phase | תוכן | סטטוס |
|-------|------|--------|
| A | Audit, ארכיטקטורה, תאימות לאחור | **In Development** (מסמך זה) |
| B | אמצעי תשלום, צ׳קים, חיובים נלווים, התאמות | Not Started |
| C | Tenant Financial tab + מודול נכס | Not Started |
| D | מונים | Not Started |
| E | Payment/Accounting abstractions + Mock | Not Started |
| F | פריסה ואינטגרציות אמיתיות | Blocked (אישור) |

## בדיקות מתוכננות (Phase B+)

חלקי/מלא, כפל חיוב, צ׳ק שחזר, מע״מ היסטורי, webhook כפול — ראה מפרט QA פיננסי במאסטר.