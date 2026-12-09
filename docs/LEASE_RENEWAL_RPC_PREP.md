# Lease renewal — RPC prep (לא לפריסה ללא אישור)

**Supabase ref (יעד בלבד):** `ynpdtbgmbunntckqmcaf`  
**סטטוס:** Draft — מיגרציה ב־PR נפרד, **לא** חלק מפריסת UI.

## מטרה

1. `renew_lease_atomic` — חידוש אטומי (סגירת קודם + יצירת חדש + מניעת חפיפות).
2. `activate_due_scheduled_leases` — הפעלת חוזים עתידיים בתאריך התחלה (cron / pg_cron).

## לפני פריסה

- [ ] אישור מפורש מבעל המערכת
- [ ] בדיקות RLS + `security definer`
- [ ] Vitest / SQL tests על staging branch
- [ ] הפעלת `VITE_ENABLE_LEASE_RENEWAL=true` רק אחרי אימות RPC בפרוד

## קובץ

`supabase/migrations/20261207120000_lease_renewal_rpc_prep.sql`