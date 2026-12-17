# Database Backup, Disaster Recovery & Restore Verification — Discovery (P1)

**סטטוס:** Discovery + **Wave 2 DEVELOPMENT** (סינתטי) · **לא** COMPLETED · **אין רכישה / אין ייצוא נתונים אמיתיים / אין שינוי Production**  
**פרויקט:** `ynpdtbgmbunntckqmcaf` · אזור `eu-central-1` · Postgres 17.6  
**ממצא API (17.12.2026):** `walg_enabled=true` · `pitr_enabled=false` · `backups=[]` · `physical_backup_data={}` · PITR add-on לא נבחר

## יעדי שחזור (טיוטה לאישור)
| מדד | יעד מוצע |
|-----|----------|
| RPO | ≤ 24ש׳ (daily) או ≤ 2דק׳ (PITR) |
| RTO | ≤ 4ש׳ לשחזור DB בסביבה מבודדת; ≤ 8ש׳ ל־Production עם חלון תחזוקה |
| היקף | PostgreSQL + רשימת buckets/metadata · הגדרות Edge/Secrets **בנפרד** (לא ב־DB dump) |

## רכיבי גיבוי נדרשים
1. **PostgreSQL מוצפן** — logical (`pg_dump`/CLI) ו/או physical (Supabase daily/PITR).
2. **Storage ומסמכים** — אובייקטים ב־Storage אינם בתוך DB dump (רק metadata). נדרש sync נפרד ל־bucket קריטיים.
3. **הגדרות ותשתיות** — רשימת Edge versions · flags · (Secrets ב־vault מקומי מוצפן לבעלים בלבד, לא ב־Git).
4. **אחסון נפרד** — חשבון object-storage ייעודי (S3/GCS/B2) עם הצפנה at-rest + מפתחות נפרדים מ־Supabase.
5. **אוטומציה** — GitHub Action / scheduled runner עם OIDC · ללא הדפסת Secrets.
6. **מדיניות שמירה** — יומי 7 · שבועי 4 · חודשי 6 (טיוטה).
7. **אימות תקינות** — checksum · גודל מינימלי · `pg_restore --list` על עותק.
8. **שחזור מבודד** — פרויקט/DB זמני · השוואת ספירות (leases/profiles/inquiries/migrations) · בדיקת RLS.

## אפשרויות ועלות משוערת (USD/חודש)
| אפשרות | DB | Storage sync | הערות | עלות משוערת |
|--------|-----|--------------|--------|-------------|
| **S0 — מצב נוכחי** | אין עותק נגיש ב־API | אין | סיכון גבוה | $0 |
| **S1 — Pro daily backups** | 7 ימים physical/daily | ידני/נפרד | אם הפרויקט עדיין ללא daily חשוף | לפי תוכנית Pro |
| **S2 — PITR 7** | RPO ~2דק׳ | נפרד | מחליף daily לפי תיעוד Supabase | ~$100 |
| **S3 — PITR 14/28** | חלון ארוך | נפרד | compliance | ~$200 / ~$400 |
| **S4 — Logical dump עצמאי** | `supabase db dump` מוצפן ל־S3 | rclone/s3 sync מוצפן | חסכוני · שליטה מלאה | אחסון ~$1–5 + דקות CI |
| **S5 — S1 או S2 + S4** | כפל הגנה | כן | מומלץ ל־SaaS | Pro/PITR + אחסון |

### המלצת Discovery (לאישור בלבד)
1. **קצר טווח (חסכוני):** S4 — גיבוי logical מוצפן יומי + שמירה שבועית/חודשית + רשימת Edge/flags; בדיקת שחזור רבעונית לפרויקט זמני.  
2. **בינוני:** S1 (daily Supabase) + S4 off-site.  
3. **מחמיר:** S2 PITR-7 + S4 + תרגול שחזור חודשי.

**אין להפעיל PITR/Pro/שינוי תוכנית ללא אישור מפורש.**

## השוואה מול PITR Supabase
| | Daily backups | PITR | Logical off-site (S4) |
|--|---------------|------|------------------------|
| RPO | עד ~24ש׳ | עד ~2דק׳ | לפי תזמון (למשל 24ש׳) |
| שליטת בעלים | Dashboard | Dashboard | מלאה (מפתחות+מיקום) |
| Storage objects | לא | לא | נפרד חובה |
| עלות קבועה | כלולה ב־Pro+ | ~$100+ | נמוכה יחסית |
| תלות בספק | גבוהה | גבוהה | מופחתת |

## תוכנית אימות (סביבה מבודדת)
1. יצירת פרויקט/DB scratch (לא Production).  
2. שחזור dump אחרון (סינתטי בשלב ראשון).  
3. השוואת counts + `schema_migrations`.  
4. בדיקת `platform_owner_principal` · ban gates · RLS sample.  
5. תיעוד RTO בפועל + דוח לבעלים.  
6. **אין** שחזור מלא על Production ללא אישור + חלון תחזוקה.

## מה לא לעשות כעת
- לא לרכוש add-on.
- לא לייצא DB אמיתי לספק חיצוני.
- לא לשנות PITR/compute/custom domain.
- לא למחוק נתונים כחלק מ־Rollback.

## S4 + Wave 2 toolkit (dev-only, PR #148)
- ענף: `feature/backup-s4-dev-toolkit` — `scripts/backup/` + `fixtures/backup/synthetic/`.
- תיעוד: `scripts/backup/README_S4_HE.md` · `scripts/backup/README_WAVE2_HE.md` · `docs/comms-audit/BACKUP_WAVE2_PLAN_HE.md`.
- בדיקות: `BACKUP_PASSPHRASE='nexestate-s4-synthetic-fixture-dev-only' node scripts/backup/backup-wave2.test.mjs`.
- תזמון סינתטי: `.github/workflows/backup-wave2-synthetic.yml` (ללא Secrets).
- **אין** ייצוא DB מרחוק, אין אחסון בתשלום, אין PITR — המשך דורש אישור בעלים.

## קריטריוני קבלה לחבילת המימוש
- [x] סקריפט גיבוי מוצפן מתועד (dev) — `scripts/backup/`  
- [x] מדיניות שמירה — `lib/retention-policy.mjs` + docs  
- [x] restore מבודד + post-restore + RPO/RTO סינתטי — `run-wave2-drill.mjs`  
- [x] Storage גיבוי נפרד (סינתטי) — `storage-synthetic-backup.mjs`  
- [x] התראת כשל (dry-run, WP-D hook) — `lib/backup-failure-alert.mjs`  
- [ ] Runbook Rollback משולב ל־release  
- [ ] אישור בעלים לפני חיבור אחסון חיצוני / PITR / dump אמיתי  
- [ ] **COMPLETED** — נשאר **DEVELOPMENT** עד אישור בעלים וייצור  
