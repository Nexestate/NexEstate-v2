import { Sparkles } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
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
  const bulk = useLocation().pathname.endsWith('/bulk');
  useSetPageHeader(
    bulk ? 'ייבוא מרוכז' : 'ייבוא חוזה',
    demo
      ? 'מצב הדגמה — מסמכי דוגמה בלבד, בלי עדכון חוזים אמיתיים'
      : 'העלאה, קריאת המסמך, התאמה לשוכר וליחידה ואישור אנושי',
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
          title="אין הרשאה לייבוא חוזה"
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
          title="ייבוא חוזה אינו זמין בסביבה זו"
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
          : 'עיבוד מקומי; שמירה בענן כבויה במצב הדגמה'
      }
      breadcrumbs={[
        { label: 'לוח בקרה', to: '/broker' },
        { label: bulk ? 'ייבוא מרוכז' : 'ייבוא חוזה' },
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
          className={
            /הוחזרה|נעצרה|חסומה|נכשלה/.test(applyPreview)
              ? 'mb-4 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive whitespace-pre-wrap'
              : 'mb-4 rounded-xl border border-success/40 bg-success/10 px-4 py-3 text-sm text-success whitespace-pre-wrap'
          }
          role="status"
        >
          {applyPreview}
        </div>
      ) : null}
      <p className="mb-4 text-sm text-muted-foreground">
        {isAiLeaseStorageUploadEnabled()
          ? 'לאחר העלאה מוצלחת המסמך המקורי נשמר באחסון פרטי לפי החשבון שלכם.'
          : 'במצב זה הקובץ נשמר במכשיר בלבד.'}
        {demo ? ' מצב הדגמה מציג מסמכי דוגמה בלבד.' : ' אין עדכון אוטומטי של חוזים קיימים.'}
      </p>
      <AiLeaseImportWorkspace userId={user.id} onApplyPreview={setApplyPreview} mode={bulk ? 'bulk' : 'single'} />
    </BrokerWorkspaceShell>
  );
}
