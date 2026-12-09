# Navigation IA Audit — Broker (Dec 2026)

> **עדכון 2026-12-07:** ארכיטקטורת Property-Centric — ראה `docs/PROPERTY_CENTRIC_ARCHITECTURE_AUDIT.md` (גובר על מסמך זה).

## בעיה (לפני)

- תפריט צד תחת כל נכס: יחידות + שוכרים (כפילות מול מסכים גלובליים).
- לשונית «יחידות» בנכס הפנתה ל־`/broker/units?property=` (scope מעורב).
- פריטי צד גלובליים נשארו «פעילים» בתוך workspace של נכס.
- תשלומים עם `PropertySubNav` כפול.

## עקרון (אחרי)

| סוג | נתיבים | ניווט |
|-----|--------|--------|
| **גלובלי** | `/broker/properties`, `/units`, `/tenants`, `/leases`, … | תפריט צד גלובלי בלבד |
| **נכס** | `/broker/properties/:id?tab=` | `PropertySubNav` דביק אחד |

### לשוניות נכס

סקירה | יחידות | שוכרים | חוזים | תחזוקה | פעילות

### תחת «נכסים מנוהלים» בצד

רק קישור לעמוד הנכס — **ללא** תת-פריטי שוכרים/יחידות.

## רכיבים משותפים

| מודול | רכיב | Global | Property |
|--------|--------|--------|----------|
| יחידות | `ManagedUnitsSection` | `UnitsPage` | `?tab=units` |
| שוכרים/חוזים | `PropertyTenantsSection` | `TenantsPage` | `?tab=tenants|leases` |

Redirects: `?property=` על `/broker/units` → `/broker/properties/:id?tab=units`.

## Active state

- `brokerGlobalNav.ts` — גלובלי לא פעיל בתוך `/broker/properties/:id`.
- `propertyNav.ts` — לשונית נכס לפי `tab`.

## נותר להמשך

- איחוד מלא של מסך תשלומים (רכיב משותף כמו יחידות).
- `BrokerWorkspaceShell` אחיד לכל מסכי הרשימה.
- QA מחובר + צילומי מסך מלאים (ראה smoke בדוח סבב).