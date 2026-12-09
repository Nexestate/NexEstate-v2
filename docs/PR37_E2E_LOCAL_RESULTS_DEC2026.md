# PR #37 — תוצאות Playwright מקומי (Supabase Local)

**ענף:** `infra/pr6-tenant-documents-migration-ready`  
**פקודה:** `LOCAL_E2E_SUPABASE=1 npx playwright test -c playwright.local.config.ts`  
**תאריך:** 2026-12-09

## תוצאה

| בדיקה | תוצאה |
|--------|--------|
| התחברות → עריכת שוכר → העלאה → metadata → כספת → תצוגה מקדימה → signed URL | **PASS** (5/5) |
| משתמש ללא הרשאה (Storage) | **PASS** |
| Partner בנכס משותף (Storage) | **PASS** |
| מסמך היסטורי בנתיב Storage | **PASS** |
| כשל העלאה ללא חוזה פעיל — ללא metadata חדש | **PASS** |

**צילומי מסך** (בסביבת הריצה האחרונה):

- `test-results/documents-vault-local-Docu-abb69-preview-→-download-→-filter-local-desktop/01-vault-list.png`
- `02-tenant-upload.png`
- `03-filter-missing.png`
- `04-preview-modal.png`
- `05-vault-after-upload.png`

## תיקונים נלווים (אותו ענף)

- `scripts/build-local-e2e.mjs` — הטמעת `VITE_SUPABASE_*` בזמן build ל-preview.
- `propertiesService` — הסרת embed שבור `property_units → tenants` (שבר `fetchProperties` ב-local).
- `TenantEditModal` — מעבר `property_id` לפאנל מסמכים.

## לא בוצע ב-E2E UI

- Partner דרך ממשק (רק API/Storage) — מומלץ smoke ידני אחרי פריסה.

## סטטוס פריסה

| תווית | ערך |
|-------|-----|
| LOCAL E2E | ✅ |
| READY FOR PRODUCTION APPROVAL | ✅ (migration + frontend יחד) |
| DEPLOYED | ❌ |