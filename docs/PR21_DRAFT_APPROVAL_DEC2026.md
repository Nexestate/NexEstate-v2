# PR #21 Draft — חידוש חוזים (אישור פריסה עתידי)

**ענף:** `prep/lease-renewal-ui-rpc` · **SHA:** `70fa867`  
**סטטוס:** Draft — **לא למיזוג ל-main ללא אישור**

| בדיקה | תוצאה |
|--------|--------|
| `local-lease-renewal-e2e.mjs` (RPC ישיר) | **PASS** — מיידי, עתידי, מע"מ אטומי |
| Playwright UI | **לא הושלם** — דורש `LOCAL_E2E_SUPABASE=1` + `VITE_ENABLE_LEASE_RENEWAL` + `VITE_USE_RENEW_LEASE_RPC` |
| `activate_due_scheduled_leases` | stub — **לא מוכן לפרוד** |

**מוכן לאישור פריסה:** ❌ (חסר UI E2E + activation job)
