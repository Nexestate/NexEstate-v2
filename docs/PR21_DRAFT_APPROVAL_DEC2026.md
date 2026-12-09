# PR #21 Draft — חידוש חוזים (אישור פריסה עתידי)

**ענף:** `prep/lease-renewal-ui-rpc` · **SHA:** עדכני ב-push  
**סטטוס:** Draft — **לא למיזוג ל-main ללא אישור**

| בדיקה | תוצאה |
|--------|--------|
| `local-lease-renewal-e2e.mjs` | **PASS** — מיידי, עתידי, מע"מ, `activate_due_scheduled_leases`, `renewal_of_lease_id` |
| Playwright UI→DB | **PASS** — `LOCAL_E2E_SUPABASE=1` + renewal RPC env ב-`playwright.local.config.ts` |
| `activate_due_scheduled_leases` | **מימוש מלא** במיגרציה `20261207120000` (local בלבד עד אישור) |
| תלות | מומלץ **PR #46** `fetchProperties` (כלול זמנית בענף) |

**מוכן לאישור פריסה:** ⚠️ Draft — RPC+migration לא בפרוד; דורש cron/`service_role` ל-activation בפרוד.
