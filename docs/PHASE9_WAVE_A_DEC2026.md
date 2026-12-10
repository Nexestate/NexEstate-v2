# Phase 9 — Wave A (Dec 2026)

## שורש התקלה — שני אשפי הנכס

ב-`src/config/navigation.ts` לפריט **נכסים לשיווק** הוגדר `addNew: 'property'` (אשף מנוהל) במקום `marketing_property`. לחיצה על **+** בסרגל הצד פתחה את `ManagedPropertyCreateWizard` גם מאזור השיווק.

## תיקונים

- `addNew: 'marketing_property'` + אשף **MarketingPropertyCreateWizard** (כותרת «הוספת נכס לשיווק»).
- אשף מנוהל: «הוספת נכס מנוהל» + **PropertyImageUploader** (העלאה אחרי יצירת רשומה).
- מכרזים: `+` בסרגל, זכאות נכס (`auctionEligibility` + מיגרציה `20261210400000`), Empty state.
- Edge: `save-integration-connection` נפרס דרך `invoke-supabase-deploy.mjs` (פרויקט `ynpdtbgmbunntckqmcaf`).

## בדיקות

- Vitest **141/141**
- `phase9-wizard-routing.spec.ts` — 2/2 PASS