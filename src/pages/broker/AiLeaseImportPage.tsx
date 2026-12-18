import { Sparkles } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AiLeaseImportWorkspace } from '../../components/aiLease/AiLeaseImportWorkspace';
import { BrokerWorkspaceShell } from '../../components/broker/BrokerWorkspaceShell';
import { Badge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import { useAuth } from '../../contexts/AuthContext';
import { useSetPageHeader } from '../../contexts/PageHeaderContext';
import { isAiLeaseImportPilotEnabled, isAiLeaseStorageUploadEnabled } from '../../lib/productCapabilities';
import { canAccessAiLeaseImport } from '../../lib/roles';
import { isDemoMode } from '../../lib/services/serviceHelpers';

export function AiLeaseImportPage() {
  const demo = isDemoMode();
  useSetPageHeader(
    'ייבוא חוזים',
    demo
      ? 'מצב דמו — פיקסציות סינתטיות בלבד, אין כתיבה ל-DB'
      : 'העלאה, חילוץ מקומי והשוואה לחוזים קיימים — ללא כתיבה אוטומטית',
  );
  const [applyPreview, setApplyPreview] = useState<string | null>(null);
  const { user } = useAuth();

  if (!user) {
    return null;
  }

  if (!canAccessAiLeaseImport(user.role)) {
    return (
      <div className="p-6" dir="rtl">
        <EmptyState
          icon={Sparkles}
          title="אין הרשאה לייבוא חוזים"
          description="המודול זמין למנהלים, מתווכים ואדמינים. פנו למנהל המערכת אם נדרשת גישה."
        />
        <p className="mt-6 text-center">
          <Link to="/broker" className="text-primary font-medium hover:underline">
            חזרה ללוח הבקרה
          </Link>
        </p>
      </div>
    );
  }

  if (!isAiLeaseImportPilotEnabled()) {
    return (
      <div className="p-6" dir="rtl">
        <EmptyState
          icon={Sparkles}
          title="ייבוא חוזים אינו זמין בסביבה זו"
          description="היכולת כבויה בהגדרות המוצר. לא בוצעה הפניה שקטה — ניתן לחזור ללוח הבקרה."
        />
        <p className="mt-6 text-center">
          <Link to="/broker" className="text-primary font-medium hover:underline">
            חזרה ללוח הבקרה
          </Link>
        </p>
      </div>
    );
  }

  return (
    <BrokerWorkspaceShell
      scope="global"
      scopeDescription={
        isAiLeaseStorageUploadEnabled()
          ? 'קבצים נשמרים באחסון פרטי לפי משתמש; החילוץ מתבצע במחשב המקומי'
          : 'עיבוד מקומי; אחסון ענן כבוי במצב דמו'
      }
      breadcrumbs={[
        { label: 'לוח בקרה', to: '/broker' },
        { label: 'ייבוא חוזים' },
      ]}
      actions={
        <Badge variant="warning" className="gap-1">
          <Sparkles className="h-3 w-3" />
          אישור אנושי — ללא עדכון חוזים קיימים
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
        אחסון ענן פרטי: {isAiLeaseStorageUploadEnabled() ? 'מופעל' : 'כבוי'}
        {demo ? ' · מצב דמו מציג פיקסציות סינתטיות בלבד' : ' · אין שימוש ב-OCR מדומה כעיבוד אמיתי'}
      </p>
      <AiLeaseImportWorkspace userId={user.id} onApplyPreview={setApplyPreview} />
    </BrokerWorkspaceShell>
  );
}
