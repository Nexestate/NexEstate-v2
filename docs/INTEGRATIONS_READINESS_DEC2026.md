# אינטגרציות — טבלת מוכנות (Phase 9)

_אין סליקה/חשבוניות אמיתיות ב-QA. `INTEGRATION_CREDENTIALS_KEY` לא משתנה._

| ספק | Adapter | Credentials validate | Encrypted storage | Sandbox | Real connect verified | Webhook | תשלומים | חשבוניות | Idempotency | Disconnect/Rotate | Production ready |
|-----|---------|---------------------|-------------------|---------|----------------------|---------|---------|----------|-------------|-------------------|------------------|
| **Morning** | Edge + `morningAdapter` | כן (OAuth Sandbox) | כן (Edge) | כן | דורש מפתחות לקוח אמיתיים | לא אומת | — | מסמכים (מסמך) | חלקי (Edge) | כן + audit | **לא** — UI `mock_local` |
| **iCount** | Edge `icount-adapter` | כן | כן | תיעוד לא אחיד | לא ב-QA | לא | — | API v3 (מסמך) | חלקי | כן | **לא** |
| **SUMIT** | Edge `sumit-adapter` | כן | כן | לא אומת | לא ב-QA | לא | משולב (מסמך) | כן | חלקי | כן | **לא** |
| **GROW** | Edge `grow-adapter` | כן (ping Sandbox) | כן | מסמך רשמי | דורש מפתחות Meshulam | מסמך | מסמך | — | חלקי | כן | **לא** |
| **Cardcom** | Edge `cardcom-adapter` | כן (ללא חיוב) | כן | LowProfile | דורש מסוף | לא | מסמך | — | חלקי | כן | **לא** |
| **PayPlus** | Edge `payplus-adapter` | כן (ללא חיוב) | כן | מסמך | דורש מפתחות | מסמך | מסמך | — | חלקי | כן | **לא** |
| **Tranzila** | Edge `tranzila-adapter` | מבנה credentials | כן | IP allowlist אצל ספק | לא מלא ב-QA | לא | מסמך | — | חלקי | כן | **לא** |

**מדיניות UI:** סטטוס «מחובר» רק אחרי `test_only`/`save` מוצלח מול Edge. אין ספק חובה.

**בדיקות אבטחה:** `scripts/local-integration-security.mjs` — 4/4.