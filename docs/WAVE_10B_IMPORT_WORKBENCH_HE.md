# גל 10ב — דוח מסירה: סביבת בדיקת ייבוא (Workbench)

## סיכום

שלב 3 בייבוא חוזים הוחלף מטופס ארוך (`LeaseImportReviewStep` + טבלאות כפולות) ל-**`LeaseImportReviewWorkbench`**: פאנל נתונים + PDF בחלוקה ~58/42 (ידית רוחב), עריכה נקודתית, מצבי ממוקד/כל הפרטים/מתקדם, השלמה מקטלוג, תנאים כספיים באזור אחד, נספח/מורחב ב-`<details>`, פס תחתון דביק.

---

## אימות פרסום (PR #196 · SHA `9bfa4d3`)

| בדיקה | תוצאה |
|--------|--------|
| GitHub `main` | `9bfa4d3f57f733005c056b398dd54d2de2281bbc` |
| Production | https://www.nexestate.co |
| Index bundle | `assets/index-BwqPmG1J.js` |
| Chunk ייבוא (lazy) | `assets/AiLeaseImportPage-BSznPb44.js` |
| סמני workbench בפרוד | `ממוקד`, `data-testid="lease-import-data-pane"` — **נמצאו בצ’אנק** |

---

## צילומי מסך שלב 3 — לפני / אחרי (fixture סינתטי · 1920×1080)

| | קובץ |
|---|------|
| **לפני (#195 · `1cf89fd`)** | [`docs/wave-10b-screenshots/195-step3-1920x1080-before.png`](wave-10b-screenshots/195-step3-1920x1080-before.png) |
| **אחרי (#196 · workbench)** | [`docs/wave-10b-screenshots/196-step3-1920x1080-after.png`](wave-10b-screenshots/196-step3-1920x1080-after.png) |

רזולוציות נוספות (אחרי): `docs/wave-10b-screenshots/` — 1440×900, 1366×768, מובייל 390.

נוצרו ב-`e2e/lease-import-workbench-metrics.spec.ts` ו-`e2e/lease-import-step3-legacy-snapshot.spec.ts` (preview מ-worktree `1cf89fd` על פורט 4175).

---

## מדידת גובה וגלילה (אותו fixture סינתטי)

### #195 (`195-step3-legacy-metrics.json`)

| מדד | ערך |
|-----|-----|
| `input` גלויים | **23** |
| גלילת עמוד לכפתור «המשך לאישור» (`pageScrollToFooter`) | **~4295px** |

### #196 / 10ב (`docs/wave-10b-metrics/*.json`)

| Viewport | `visibleTextInputs` | `pageScrollToFooter` | `docPaneHeight` | גלילה פנימית נתונים |
|----------|---------------------|----------------------|-----------------|----------------------|
| 1920×1080 | **0** | ~2696 | ~894 | 0 (פאנל נפרש לגובה תוכן) |
| 1440×900 | 0 | ~2880 | ~772 | 0 |
| 1366×768 | 0 | ~3016 | ~682 | 0 |
| 390×844 | 0 | ~593 | — | **~2327** (טאב נתונים) |

### אחוז צמצום מול #195

| מדד | צמצום |
|-----|--------|
| שדות הזנה גלויים | **100%** (23 → 0) |
| גלילת עמוד לפעולות (מדידה ישירה) | **~37%** (4295 → 2696) |
| מודל UI (Vitest · `multi-period`) | **≥55%** אומדן גובה ממשק ממוקד מול רשימת שורות #195 |
| שדות אופציונליים ריקים בממוקד | **0** (corpus אמרטק) |

**פרשנות:** ב-10ב אין טופס «מלא» של עשרות `input` במסך הראשון; העומק עובר לפאנל נתונים + PDF גבוה (~894px בדסקטופ). בדסקטופ עדיין נדרשת גלילת עמוד מתונה לפס הפעולות — אך ללא צפיפות שדות #195.

---

## שלבים 2 ו-4 — עמידה בדרישות

| שלב | דרישה | סטטוס |
|-----|--------|--------|
| **2 — שיוך** | סיכום סריקה קומפקטי, בלי שכפול שלב 3 | **הושלם** — `LeaseImportMatchStep`: `ScanSummary` דו-טורי, `children` לפאנל התאמה בלבד |
| **4 — אישור** | סיכום עסקי, לא טופס שני | **הושלם** — `LeaseImportConfirmStep`: תגיות workbench (`WorkbenchStats`), `LeaseImportApprovalSummary`, אין שדות עריכה |
| פערים אפשריים | סיכום עסקי עשיר יותר בשלב 4; עוד צמצום כרטיסים מול כותרת האשף | backlog גל 10ג / UX |

---

## Parser (fixture) מול OCR מלא — אמרטק

| מסלול | מה זה | שימוש |
|--------|--------|--------|
| **Fixture / corpus** | טקסט `commercial-per-sqm` ועוד ב-`EXTRACTION_CORPUS` | Vitest, Playwright סינתטי, מדדי workbench — **לא** מחליף PDF מקורי |
| **OCR מלא** | ריצת Tesseract/ענן על PDF אמרטק אצל הבעלים | איכות שדות, רעש OCR, זמני ריצה — **נפרד** מבדיקות corpus |
| **פרוד** | pipeline כמו ב-local עם אחסון משתמש | אימות חי דורש חשבון מורשה |

### איכות חילוץ (corpus אמרטק + שיפורים מקומיים)

| שדה | corpus / parser |
|-----|------------------|
| שוכר, ח.פ., שטח נטו, תחילה | זוהו |
| מחיר למ״ר, מע״מ | זוהו / סומנו |
| שטח משותף | % ב-`rent_schedule` / שדות (משתפר) |
| תאריך סיום | מוסק מ-«תקופת השכירות» + `start_date` (Vitest) |
| מדרגות מחיר, ערבויות, אופציות | שיפור regex ב-`parseLeaseTextToExtraction` / `leaseFinancialTerms` — ממשיך בגל Parser |

---

## QA אוטומטי

| בדיקה | תוצאה |
|--------|--------|
| Vitest | **470** |
| Build | PASS |
| Playwright synthetic import | PASS |
| Playwright workbench metrics | PASS (4 viewports) |
| Legacy snapshot #195 | PASS (worktree `1cf89fd`) |

## קבצים עיקריים

- `LeaseImportReviewWorkbench.tsx`, `LeaseImportSplitPane.tsx`, `LeaseImportInlineField.tsx`
- `leaseImportWorkbenchModel.ts`, `leaseImportCatalogPrefill.ts`
- `LeaseImportMatchStep.tsx`, `LeaseImportConfirmStep.tsx`

## פרסום

- **PR #196** — מוזג · SHA `9bfa4d3`
- יעד: `Nexestate/NexEstate-v2` → Vercel `nexestate_v2` → https://www.nexestate.co

## המשך — גלים 11–12 (בתהליך)

- **גל 11:** משטחי Bspace (`surface-bspace-card`, `kpi-card-bspace`) — דשבורד + KPI; ראו `docs/WAVE_11_BSPACE_SURFACE_HE.md`
- נכסים, יחידות, שוכרים, חוזים, כספים, תחזוקה, התראות, עוזר תפעולי — ללא עצירה לאישור בעלים
- חסמים קיימים: SQL רגיש, מיתוג פרוד גלובלי, חוזים אמיתיים ב-QA