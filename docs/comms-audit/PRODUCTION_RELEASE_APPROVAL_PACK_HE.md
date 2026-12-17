# חבילת אישור Production מרוכזת — NexEstate

**יעד:** `Nexestate/NexEstate-v2` · Supabase `ynpdtbgmbunntckqmcaf` · `https://www.nexestate.co` · Vercel `nexestate_v2`  
**עודכן:** 17.12.2026  
**מטרה:** ריכוז כל פעולות Production הרגישות לאישור בעלים אחד — לא להחיל דבר ללא סימון מפורש.

---

## A. כבר באתר החי (FE / docs — ללא Backend חדש)

| פריט | מצב |
|------|-----|
| Admin Users UX (#146) | DEPLOYED |
| Notifications center + usability (#147, #157) | DEPLOYED FE · SQL held |
| Backup toolkit סינתטי (#148) | DEPLOYED scripts |
| AI Lease Stage 1 / 1.5 (#150, #158) | DEPLOYED FE סינתטי |
| Admin Property drill-down (#151, #159) | DEPLOYED FE |
| Finance automations prefs מקומי (#154) | DEPLOYED FE |
| Maintenance/vendors דמו (#155) | DEPLOYED FE |
| Tenant portal flag (#156) | DEPLOYED FE (כבוי ללא flag) |

---

## B. ממתינים לאישור רגיש (Hold)

| PR / נושא | סוג | השפעה | Rollback |
|-----------|-----|--------|----------|
| **#149** C2 inbound Edge | Edge `verify_jwt=false` + Svix | קליטת מייל נכנס | undeploy / disable webhook / kill-switch |
| **#144** C1 allowlist | Secrets + Edge + kill switch flip | שליחת UAT אחת | kill switch true |
| Held SQL WP-D notifications | Migration RLS/RPC | dedupe/emit server | reverse migration |
| Held SQL C2 inbound messages | Migration | אחסון inbound | drop held tables |
| Held SQL finance automation prefs | Migration | prefs בשרת | drop table |
| Held SQL service_requests/vendors | Migration | תחזוקה אמיתית | drop tables |
| Held Storage `ai-lease-imports` | Storage + RLS | העלאת חוזים | remove bucket |
| Backup off-site / prod dump | Infra + secrets | ייצוא נתונים | revoke keys / stop jobs |

מגבלות קבועות: Kill Switch C1 **true** · Migration **62000** לא · **#118** ללא שינוי · Video Studio **OFF** · אין iCount.

---

## C. Checklist אישור בעלים (לסמן לפני כל פריט)

1. [ ] Diff נבדק (קבצים + הרשאות)  
2. [ ] בדיקות אבטחה / RLS מתועדות  
3. [ ] השפעה על נתונים קיימים מובנת (כולל 29 חוזים — **אין שינוי**)  
4. [ ] תוכנית Rollback כתובה  
5. [ ] אין שליחת מייל / webhook / secrets ללא סעיף ייעודי  
6. [ ] יעד מאושר: `ynpdtbgmbunntckqmcaf` בלבד  

---

## D. סדר מומלץ לאחר אישור

1. WP-D held migration (notifications) → בדיקות RLS מקומיות → אז emitters Edge  
2. Finance prefs held → בדיקה → אז automations dry-run  
3. Ops service_requests held → tenant portal real  
4. AI lease storage bucket (dev/staging first)  
5. C2 #149 Edge + DNS (אחרי security review)  
6. C1 #144 allowlist UAT  
7. Backup production off-site  

---

## E. מה לא כלול בחבילה זו

שינוי חוזים/כספים היסטוריים · ספק AI חיצוני · שירות בתשלום · פרויקטים אחרים.
