import { RefreshCw } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { financeErrorDiagnostics, financeErrorMessage } from '../../lib/finance/ledger';
import { Button } from '../ui/Button';

type Props = {
  error: unknown;
  onRetry?: () => void;
  action?: string;
};

export function FinancePanelError({ error, onRetry, action = 'טעינת נתוני כספים' }: Props) {
  const { user } = useAuth();
  const isStaff = user?.role === 'admin' || user?.role === 'superadmin';
  const message = financeErrorMessage(error);
  const diag = isStaff ? financeErrorDiagnostics(error, action) : null;

  return (
    <div
      role="alert"
      className="rounded-xl border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm text-destructive dark:border-destructive/70 dark:bg-destructive/20 dark:text-red-200"
    >
      <p className="font-medium">{message}</p>
      {diag ? (
        <pre className="mt-2 max-h-40 overflow-auto rounded-lg bg-black/20 p-2 text-[11px] leading-relaxed text-destructive/90 dark:text-red-100/90">
          {diag}
        </pre>
      ) : null}
      {onRetry ? (
        <Button type="button" size="sm" variant="outline" className="mt-3 border-destructive/40" onClick={onRetry}>
          <RefreshCw className="h-4 w-4" />
          נסו שוב
        </Button>
      ) : null}
    </div>
  );
}