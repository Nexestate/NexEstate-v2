# RTL Audit — Dec 2026 (in progress)

_Process flow direction: Hebrew horizontal wizards run **right → left** (`ProcessFlowSteps`). Directional chevrons only where they indicate flow._

## Completed in code (this release)

| Area | Screen / component | Change |
|------|-------------------|--------|
| Finance | Property meters | `ProcessFlowSteps` (#61) |
| Brokerage | Agreement wizard | `ProcessFlowSteps` + active step (#62) |
| Managed property | Create/edit wizard | `ProcessFlowSteps` (#62) |
| Brokerage | Success modal | Back/continue labels; PDF preview label |
| Signing | `SignPage` | באנר «טרם נחתם»; הודעות שגיאה בעברית |
| Integrations | Settings hub | כפתור בדיקה Sandbox ללא שמירה |

## Verified patterns (spot-check)

| Area | Finding | Action |
|------|---------|--------|
| Managed wizard | «הקודם» uses `ChevronRight`, «הבא» uses `ChevronLeft` | OK for RTL |
| `ProcessFlowSteps` | `ChevronLeft` between steps, RTL flex | OK |

## Still to audit (Phase 5 backlog)

- `LeaseRenewalModal` (single panel — labels only)
- `SignPage` / public signing
- `UnitOnboardingModal`, `TenantEditModal`
- Unit/property marketing modals
- Finance panels (`TenantFinancePanel`, `PropertyFinancePanel`)
- CRM: Clients, Leads, Tasks, Kanban
- Reports, Settings, Integrations hub
- Admin / Buyer dashboards
- Public landing (hero, categories, footer)

## Mobile widths to capture

320, 360, 390, 430, 768, 1024, 1440 — see `e2e/responsive-shell.spec.ts` + screenshot pass (planned).