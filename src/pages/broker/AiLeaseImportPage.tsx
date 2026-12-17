import { Sparkles } from 'lucide-react';
import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { AiLeaseImportWorkspace } from '../../components/aiLease/AiLeaseImportWorkspace';
import { BrokerWorkspaceShell } from '../../components/broker/BrokerWorkspaceShell';
import { Badge } from '../../components/ui/Badge';
import { useAuth } from '../../contexts/AuthContext';
import { useSetPageHeader } from '../../contexts/PageHeaderContext';
import { isAiLeaseImportPilotEnabled, isAiLeaseStorageUploadEnabled } from '../../lib/productCapabilities';
import { canAccessAiLeaseImport } from '../../lib/roles';

export function AiLeaseImportPage() {
  useSetPageHeader('ייבוא חוזים (DEV)', 'WP-AI-LEASE — פיקסציות סינתטיות, אין כתיבה ל-DB');
  const [applyPreview, setApplyPreview] = useState<string | null>(null);
  const { user } = useAuth();

  if (!isAiLeaseImportPilotEnabled()) {
    return <Navigate to="/broker" replace />;
  }
  if (!user || !canAccessAiLeaseImport(user.role)) {
    return <Navigate to="/broker" replace />;
  }

  return (
    <BrokerWorkspaceShell
      scope="global"
      scopeDescription="IndexedDB כברירת מחדל; Supabase רק עם VITE_ENABLE_AI_LEASE_STORAGE"
      breadcrumbs={[
        { label: 'לוח בקרה', to: '/broker' },
        { label: 'ייבוא חוזים' },
      ]}
      actions={
        <Badge variant="warning" className="gap-1">
          <Sparkles className="h-3 w-3" />
          שלב 1 — ללא כתיבה ל-Production
        </Badge>
      }
    >
      {applyPreview ? (
        <div
          className="mb-4 rounded-xl border border-success/40 bg-success/10 px-4 py-3 text-sm text-success whitespace-pre-wrap"
          role="status"
        >
          {applyPreview}
        </div>
      ) : null}
      <p className="mb-4 text-sm text-muted-foreground">
        אחסון ענן: {isAiLeaseStorageUploadEnabled() ? 'מופעל' : 'כבוי'}
      </p>
      <AiLeaseImportWorkspace userId={user.id} onApplyPreview={setApplyPreview} />
    </BrokerWorkspaceShell>
  );
}