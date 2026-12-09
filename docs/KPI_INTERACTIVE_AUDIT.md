# KPI interactive audit (post PR #30 / #31)

| Module | KPI | Target | Count engine |
|--------|-----|--------|--------------|
| Home | נכסים, תפוסה, שוכרים, חוזים, חוזים לטיפול, תשלומים באיחור, לידים פעילים, משימות פתוחות | `workspaceFilterParams` hrefs | demo aggregates / live fetches |
| Leads | active + per-status + clients link | `leadStatus` URL + `filterLeadsByScope` | `countLeadsByScope` |
| Tasks | not_done, open, in_progress, done | `taskStatus` | `filterTasksByStatus` |
| Property tasks | same (property scope) | `taskStatus` on property tab | filtered by property |
| Leases | active, renewal, ended, … | `filter` | `filterLeasesByListFilter` |
| Tenants | filters + missing docs | `tenantFilter` / `attention=docs` | `tenantListViewModel` |
| Units | status chips | `unitStatus` | unit list filter |
| Payments | overdue / pending / paid | `focus` | `filterPaymentsByFocus` |
| Agreements | pending / signed | `status` | `filterSigningLinksPending` / signed |
| Documents | missing | `docsFilter` / `onlyMissing` | vault section filters |
| Reports | scoped drill-down | `appendReportScope` | report period helpers |
| Overview | maintenance units link | `propertyUnitsFilterHref(maintenance)` | snapshot counts |

**Rules:** No `StatCard` `onClick`/`to` without matching URL filter. Non-interactive cards only for purely informational metrics without a stable row set.

**QA:** Playwright `e2e/kpi-and-filters.spec.ts`, `property-centric-qa.spec.ts`, responsive matrix in `playwright.config.ts`.