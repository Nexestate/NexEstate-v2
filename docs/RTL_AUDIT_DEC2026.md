# RTL Audit — Dec 2026

_Process flow direction: Hebrew horizontal wizards run **right → left** (`ProcessFlowSteps`). Directional chevrons only where they indicate flow._

## Completed in code (Phase 8)

| Area | Change |
|------|--------|
| Broker dashboard | `ForwardLinkText` on property links |
| Property workspace panels | `ForwardLinkText` on section links |
| Buyer home / shared list | `ForwardLinkText`, fixed shared detail path |
| Admin home | `ForwardLinkText` on «הכל» links |
| Landing sections | `ForwardLinkText` on market/deals/auctions links |
| Managed property wizard | `DirectionalChevron` on step nav |
| Tenant CRM table | `DirectionalChevron` pagination |

## Verified patterns

| Area | Status |
|------|--------|
| `BackButton` | `ArrowRight` — correct for RTL back |
| `ProcessFlowSteps` | `ChevronLeft` between steps |
| Brokerage wizard | «הקודם» / «המשך» + `ProcessFlowSteps` |

## Phase 9 final

| Area | Status |
|------|--------|
| `SignPage` | `dir="rtl"` + `lang="he"` על כל מצבי הדף |
| מכירות פומביות | אשף 3 שלבים, תוויות מתוכנן (לא «פעיל») |
| אינטגרציות | טקסט ללא «מחובר» לפני אימות |

## Backlog (not audited this pass)
- Finance modals, lease renewal, tenant/unit onboarding
- `PropertyCard` market «←» glyph
- `NotificationsPage` buyer links
- `DashboardMockup` marketing mock