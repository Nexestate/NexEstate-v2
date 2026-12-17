# WP-OPS — תחזוקה וספקים (Inventory + MVP)

**ענף:** `feature/wp-maintenance-vendors-mvp` · **סטטוס:** DEVELOPMENT  
**נתונים:** דמו מקומי בלבד — ללא טבלאות work orders ב-DB

## קיים

- `MaintenancePanel` — סטטיסטיקת `unit_status === maintenance` + קישור ליחידות מסוננות.
- `tenantMessaging` תבנית `maintenance` להודעות שוכר (מנהל).

## MVP בענף

- רשימת קריאות שירות (work orders) לפי נכס — fixtures מ-`workOrdersDemo.ts`.
- `/broker/vendors` — רשימת ספקים בסיסית (דמו).

## פערים

- SLA, הקצאה לספק, תמחור, אינטגרציית מייל/SMS.
- RLS וטבלאות `maintenance_requests` / `vendors`.