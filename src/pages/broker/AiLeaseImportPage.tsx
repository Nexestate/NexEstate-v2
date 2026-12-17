import { Sparkles } from 'lucide-react';
import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { AiLeaseImportWorkspace } from '../../components/aiLease/AiLeaseImportWorkspace';
import { BrokerWorkspaceShell } from '../../components/broker/BrokerWorkspaceShell';
import { Badge } from '../../components/ui/Badge';
import { isAiLeaseImportPilotEnabled } from '../../lib/productCapabilities';
import { useSetPageHeader } from '../../contexts/PageHeaderContext';

export function AiLeaseImportPage() {
  useSetPageHeader('ייבוא חוזים (סינתטי)', 'WP-AI-LEASE שלב 1 — בדיקה אנושית בלבד, ללא עדכון חוזים קיימים');
  const [applyPreview, setApplyPreview] = useState<string | null>(null);

  if (!isAiLeaseImportPilotEnabled()) {
    return <Navigate to="/broker" replace />;
  }

  return (
    <BrokerWorkspaceShell
      scope="global"
      scopeDescription="פיילוט מקומי — מסמכים סינתטיים, תור עיבוד מדומה, אין ספק AI חיצוני"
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
      <AiLeaseImportWorkspace onApplyPreview={setApplyPreview} />
    </BrokerWorkspaceShell>
  );
}