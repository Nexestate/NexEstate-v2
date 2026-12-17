# NexEstate — Master Development Program

**מקור אמת מרכזי לתכנון** (משלים את `docs/comms-audit/FUTURE_ADMIN_COMMS_ROADMAP_HE.md` — לא מחליף משימות קיימות).  
**יעד:** `Nexestate/NexEstate-v2` · Supabase `ynpdtbgmbunntckqmcaf` · `https://www.nexestate.co` · Vercel `nexestate_v2`  
**עודכן:** 17.12.2026

## עקרונות ביצוע
- פיתוח מואץ בענפים נפרדים · PR ממוקדים · Preview/CI ללא עצירות שגרתיות.
- **אין** לפרש אישור פיתוח כאישור Production (Migration / Edge / Secrets / מיילים / שינוי נתונים).
- אין לפתח מחדש יכולת קיימת לפני Inventory.
- Kill Switch שליחת מענה C1 נשאר **כבוי** עד UAT מאושר + Allowlist.
- PR #118 ללא שינוי · Migration 62000 לא · Video Studio OFF.

---

## Inventory מודולים (מצב נוכחי)

| תחום | מצב | קיים בקוד / תשתית | פער עיקרי |
|------|------|-------------------|-----------|
| Comms A | COMPLETED | `notify-public-inquiry` v3 · claim/idempotency · Retry FE | — |
| Comms B | DEPLOYED / UAT UI | `/admin/support` Professional Center | Owner visual UAT |
| Comms C1 | DEPLOYED · email disabled | Edge `admin-reply-inquiry` v1 · tables/RPC · Kill switch | UAT send + Allowlist PR #144 (לא פרוס) |
| Comms C2 | PENDING | אין inbound webhook | Resend Inbound / חתימות / spam |
| Notifications D | PARTIAL | `notifications` table · broker/buyer pages · realtime hook · admin placeholder | מרכז אדמין · העדפות · כשלי מייל |
| Sprint E Users | COMPLETED | `admin-manage-user` · Owner Principal · ban gates | UX Polish roadmap |
| Admin Properties | PARTIAL | `PropertiesPage` · Shares · אין drill-down מלא | Property Mgmt package |
| Leases | STRONG | 29 leases prod · renew · VAT fields · agreements/signing | AI import · versioning |
| Finance | FLAGGED | ledger behind `VITE_ENABLE_FINANCE_LEDGER` · payment edges | דוחות · חובות · AI invoices |
| Tenants | PARTIAL | messaging/docs/share flags · send-tenant-messages | פורטל שוכרים מלא |
| Maintenance | THIN | `MaintenancePanel` · unit_status | קריאות SLA · ספקים |
| MFA | PENDING | roadmap item | לא ממומש מקצה לקצה |
| Video Studio | OFF | flag gated | נשאר OFF |
| Backup/DR | DEVELOPMENT (Wave 2) | S4 dev toolkit · synthetic drill · תכנית Storage נפרד | חיבור off-site / dump אמיתי — אישור בעלים |
| Auth MFA | PENDING | Email/Google/password מלאים | אין TOTP/MFA בקוד |
| Signing/PDF | STRONG | `generate-agreement-pdf` · signing links · `signed-contracts` | — |
| Storage | STRONG | property media · tenant-docs · payment-proofs (signed URLs) | sync off-site ב־Backup WP |

### Edge Functions (רשימה)
`admin-reply-inquiry` · `admin-manage-user` · `notify-public-inquiry` · `notify-share` · `send-email` · `send-signing-link` · `send-signed-copy` · `get-signing-link` · `complete-signing` · `generate-agreement-pdf` · `send-tenant-messages` · `public-sitemap` · `payment-webhook` · `init-payment-session` · `complete-payment-checkout` · `issue-invoice` · `save-integration-connection` · `admin-import-deals`

**חסרים שתועדו בעבר אך אינם ב־`supabase/functions/`:** `check-alerts` · inbound-email handler (C2).

### ממצאי Inventory מורחבים (17.12.2026)
- **Admin ACL:** `/admin/*` ל־`admin`/`superadmin` בלבד; Owner Principal הוא דגל חשבון (בדרך כלל role=`admin`) — לא לפתוח `/admin` ל־broker/owner בטעות.
- **Finance:** DB+FE עמוקים; בפרוד ledger כבוי אלא אם `VITE_ENABLE_FINANCE_LEDGER=true`.
- **Tenant portal:** אין מסלול `/tenant`; messaging/docs/share מאחורי flags; מייל יוצא לשוכרים כבוי ב־UI.
- **Maintenance:** סינון `unit_status` בלבד — אין work orders/SLA.
- **Leases:** `activate_due_scheduled_leases` עדיין placeholder ב־draft/SQL ישן.
- **Adapters:** `sumit-adapter` placeholder; iCount קיים בקוד Edge אך **אסור ב־NexEstate** ללא אישור נפרד.
- **Migration `20261229162000` (התראות פניות אופציונליות):** roadmap בלבד — **לא ב־repo / לא להחיל** (שונה מ־62000 VAT).
- **Infra לשימוש חוזר:** `invokeEdgeFunction` · `productCapabilities` · `_shared/resend.ts` · scripts QA ל־A/C1/E.

מקור Inventory מפורט: סשן Inventory אוטונומי על העץ המקומי (לשימור תכנון — לא מחליף בדיקות Production).

---

## חבילות עבודה (Work Packages)

### WP-C1-UAT — Allowlist + Controlled Send
| | |
|--|--|
| סטטוס | PR #144 מוכן · **אין Deploy** |
| תלויות | כתובת בדיקה מאושרת בעלים |
| קבלה | Allowlist fail-closed · שליחה אחת · Audit · Kill switch חזרה ל־true |
| חוסם Production | כן (Secrets/Edge/Kill switch) |

### WP-C2 — Inbound Email Threading
| | |
|--|--|
| סטטוס | Discovery |
| תלויות | C1 יציב · אין חובה ל־UAT send לסיום האפיון |
| קבלה | Spec + local mock webhook · אין DNS/prod webhook ללא אישור |
| ענף מוצע | `feature/c2-inbound-email-discovery` |

### WP-D — Notifications Platform
| | |
|--|--|
| סטטוס | Discovery + reuse `notifications` + realtime hooks · **מרכז אדמין (ענף `feature/d-admin-notifications-center`, PR פתוח — לא למזג לפני סקירה)** |
| תלויות | אירועי C1/C2 כמקור; תשתית כללית לחוזים/כספים |
| קבלה | מודל אירועים · מרכז אדמין (לא Placeholder) · read/unread · ללא כפילויות |
| הערה | לא לבנות מחדש את `notificationsService` / broker-buyer pages — להרחיב |
| ענף מוצע | `feature/d-notifications-platform` · מימוש UI אדמין: `feature/d-admin-notifications-center` |
| פער מתועד | `check-alerts` Edge חסר למרות אזכורים בתיעוד ישן |

### WP-BACKUP — Database Backup & DR (P1)
| | |
|--|--|
| סטטוס | **DEVELOPMENT** — Wave 2 תכנון מלא + כלי סינתטי (PR #148 `feature/backup-s4-dev-toolkit`, לא ממוזג) · **לא** COMPLETED |
| תלויות | אישור לפני שירות בתשלום / ייצוא חיצוני / upload off-site / dump אמיתי |
| קבלה | PostgreSQL+Storage מתוכננים · retention · checksum · drill מבודד · התראות כשל (dry-run) · RPO/RTO סינתטי |
| מסמך | `docs/comms-audit/BACKUP_DR_DISCOVERY_HE.md` · `docs/comms-audit/BACKUP_WAVE2_PLAN_HE.md` · `scripts/backup/README_S4_HE.md` · `scripts/backup/README_WAVE2_HE.md` |
| ענף מוצע | `feature/backup-s4-dev-toolkit` |

### WP-ADMIN-PROP — Admin Property Management
| | |
|--|--|
| סטטוס | Inventory + אפיון |
| תלויות | הפרדת Platform Admin vs Business Owner |
| קבלה | צפייה ניהולית · הרשאות מפורשות · Audit · אין grant גורף |

### WP-ADMIN-UX — Admin Users UX Polish
| | |
|--|--|
| סטטוס | Roadmap (ממצאי UAT E) |
| תלויות | אין תלות ב־C1 send |
| קבלה | הודעות הצלחה · תרגום Audit · נגישות/גלילה · ללא מונחים טכניים |

### WP-AI-LEASE — AI Lease Import / Reconciliation / Versioning (P1)
| | |
|--|--|
| סטטוס | **שלב 1 בפיתוח** — UI ייבוא/תור/השוואה סינתטי (`/broker/lease-import`) + ספריית reconcile; שלב 0 (fixtures+סכמה) הושלם |
| תלויות | Storage פרטי · אישור ספק AI · אין חוזים אמיתיים ל־GitHub |
| קבלה | 3 חוזים סינתטיים · human approve · אין overwrite אוטומטי · confidence/source page · תור מרובה מסמכים (mock) |

### WP-FIN — Finance & Automations
| | |
|--|--|
| סטטוס | Inventory ראשון |
| תלויות | Finance flag · human approval לפעולות רגישות |
| קבלה | מפת יכולות קיימות מול פערים · ללא שינוי נתוני prod |

### WP-OPS — Maintenance + Tenant Portal
| | |
|--|--|
| סטטוס | מאוחר יותר (שלב 5) |
| תלויות | Tenant isolation · notifications D |

### WP-GROWTH — AI Assistant / Marketing / Packaging
| | |
|--|--|
| סטטוס | שלב 6 |
| תלויות | מדיניות פרטיות AI · Video Studio נשאר OFF |

---

## סדר עדיפויות מומלץ (פיתוח מקבילי מותר)
1. WP-C1-UAT (ממתין לכתובת) במקביל ל־WP-BACKUP Wave 2 (DEVELOPMENT)  
2. WP-C2 + WP-D discovery/specs  
3. WP-ADMIN-UX (FE בלבד, סיכון נמוך)  
4. WP-ADMIN-PROP אפיון  
5. WP-AI-LEASE תכנון + synthetic fixtures  
6. WP-FIN inventory  
7. WP-OPS / WP-GROWTH לאחר תשתיות

## קריטריוני קבלה כלליים לכל חבילה
Inventory → Spec → Branch → Tests → Preview → Docs → PR.  
עצירה לאישור רק ל־Production / Secrets / תשלום / נתונים אמיתיים / שינוי בלתי הפיך.

## מצביע לדוחות
- Comms roadmap: `docs/comms-audit/FUTURE_ADMIN_COMMS_ROADMAP_HE.md`
- C1 UAT allowlist: PR #144 · `docs/comms-audit/release-artifacts/sprint-c1/UAT_ALLOWLIST_RUNBOOK_HE.md`
- rls_auto_enable sync: PR #143 MERGED · `…/RLS_AUTO_ENABLE_SYNC_HE.md`
