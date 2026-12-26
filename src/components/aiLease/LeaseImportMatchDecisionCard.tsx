import { buildConsolidatedMatchDecision } from '../../lib/aiLease/leaseImportMatchDecision';
import type { AiLeaseMatchSuggestion } from '../../lib/aiLease/mockMatchCatalog';
import { Badge } from '../ui/Badge';

export function LeaseImportMatchDecisionCard({
  suggestion,
}: {
  suggestion: AiLeaseMatchSuggestion | null | undefined;
}) {
  const decision = buildConsolidatedMatchDecision(suggestion);
  if (!decision) return null;
  return (
    <div className="rounded-xl border border-border bg-card p-3 text-sm" data-testid="lease-import-match-decision">
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-semibold text-foreground">{decision.headlineHe}</p>
        {decision.certain ? <Badge variant="success">התאמה ודאית</Badge> : null}
      </div>
      <p className="mt-1 text-muted-foreground">{decision.explanationHe}</p>
      {decision.showCandidatePicker ? (
        <p className="mt-2 text-warning">בחרו שוכר מהרשימה למטה — לא יוצרים כפילות אוטומטית.</p>
      ) : null}
    </div>
  );
}