# PR #37 — Tenant documents vault deploy approval

**SHA:** `befe5f4f`+ (`infra/pr6-tenant-documents-migration-ready`)

## Migration

`supabase/migrations/20261017130000_tenant_document_files.sql` — כבר ב-repo; לפרוס בפרוד רק אחרי אישור.

## Relation to renewal E2E

לאחר חתימה (#51), העלאת PDF לכספת דרך `uploadTenantDocument` (property + tenant scope). שילוב מלא עם חידוש — ראו `scripts/local-renewal-integrated-e2e.mjs` (חתימה; vault upload ניתן להרחבה באותו סקריפט).

## Dependencies

- אין חובת #34–#36 לפני #37.
- Bucket `tenant-documents` בפרוד.

## Owner GO

גיבוי · migration יחידה · deploy frontend עם `TenantDocumentsPanel` · smoke upload/deny cross-property.