/** Default renewal period: day after previous end → +12 months */
export function suggestedRenewalDates(previousEndIso: string): { start_date: string; end_date: string } {
  const prev = new Date(previousEndIso);
  const start = new Date(prev);
  start.setDate(start.getDate() + 1);
  const end = new Date(start);
  end.setFullYear(end.getFullYear() + 1);
  end.setDate(end.getDate() - 1);
  return {
    start_date: start.toISOString().slice(0, 10),
    end_date: end.toISOString().slice(0, 10),
  };
}