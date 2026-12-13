# A4 — Monetary input inventory (MoneyInput rollout)

`MoneyInput` applies thousands separators while editing; values submitted to the app remain plain numeric strings (no DB mutation of stored numbers).

## Using MoneyInput (monetary)

| Area | Component / field |
|------|-------------------|
| Brokerage wizard | Deal price (`BrokerageAgreementSteps`) |
| Quick add — lease | Monthly rent (`QuickAddModals`) |
| Quick add — auction | Starting bid (`CreateAuctionModal`) |
| Client CRM | Budget min/max (`ClientFormModal`) |
| Managed / marketing wizards | Asking price fields |
| Tenant edit / onboarding | Monthly rent, deposit (`TenantEditModal`, `TenantOnboardingModal`) |
| Unit onboarding | Rent, deposit, management fee (`UnitOnboardingModal`) |
| Lease renewal | New rent (`LeaseRenewalModal`) |
| Unit listing draft | Marketing ask price (`UnitListingDraftModal`) |
| Finance — add charge | Charge amount (`AddChargeModal`) |
| Finance — receipt | Total amount + per-allocation lines (`RecordReceiptModal`) |
| Finance — standing order | Amount (`TenantFinanceInstrumentsSection`) |
| Finance — checks | Check amount (`TenantFinancePanel`) |
| Finance — payment form | Amount (`PaymentFormModal`) |
| Market calculator | Price, costs, income inputs (`CalculatorPage`) |
| Marketing search | Min/max price (`MarketingAdvancedFilters` + `marketingListingSearch`) |

## Intentional exceptions (not monetary formatting)

| Field | Reason |
|-------|--------|
| Commission % | Percentage, not currency |
| VAT rate (%) | Tax rate (`AddChargeModal`, `LeaseVatFields`) |
| Room count, area (sqm) | Count / measurement (`MarketingAdvancedFilters`) |
| Meter prev/current reading, tariff | Consumption readings / rate (`PropertyMetersSection`) |
| Billing day 1–28 | Calendar day (`TenantFinanceInstrumentsSection`) |
| Allocation % / unit share | Ratio (`MeterSharedAllocationPanel`) |
| Phone (`inputMode="tel"`) | Contact, not money |

## Verification

- Unit: `src/lib/moneyInput.test.ts` (paste, empty, caret helpers).
- Manual / E2E: calculator and marketing filters in `e2e-localdb/a4-visual-qa.spec.ts` (with `CAPTURE_EVIDENCE=1` for screenshots).