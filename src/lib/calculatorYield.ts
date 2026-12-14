export type YieldInputs = {
  price: number;
  rent: number;
  expenses: number;
  downPayment: number;
  vacancyPct: number;
  acquisitionCosts: number;
};

export function computeYieldResults(input: YieldInputs) {
  const p = input.price || 0;
  const r = input.rent || 0;
  const e = input.expenses || 0;
  const d = input.downPayment || 0;
  const vac = Math.min(100, Math.max(0, input.vacancyPct || 0)) / 100;
  const acq = input.acquisitionCosts || 0;
  const effectiveRent = r * (1 - vac);
  const annualGrossRent = r * 12;
  const annualNet = (effectiveRent - e) * 12;
  const totalInvested = d + acq;
  const grossYield = p > 0 ? (annualGrossRent / p) * 100 : 0;
  const netYield = p > 0 ? (annualNet / p) * 100 : 0;
  const cashOnCash = totalInvested > 0 ? (annualNet / totalInvested) * 100 : 0;
  const paybackYears = annualNet > 0 ? (p + acq) / annualNet : 0;
  return { annualNet, annualGrossRent, grossYield, netYield, cashOnCash, paybackYears, effectiveRent };
}