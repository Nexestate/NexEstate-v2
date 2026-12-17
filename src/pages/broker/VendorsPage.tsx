import { Phone, Star, Wrench } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BrokerWorkspaceShell } from '../../components/broker/BrokerWorkspaceShell';
import { GlobalPortfolioBanner } from '../../components/broker/GlobalPortfolioBanner';
import { Badge } from '../../components/ui/Badge';
import { Card, CardContent } from '../../components/ui/Card';
import { useSetPageHeader } from '../../contexts/PageHeaderContext';
import { useAuth } from '../../contexts/AuthContext';
import { useVendorsList } from '../../hooks/useVendorsList';

export function VendorsPage() {
  const { user } = useAuth();
  const { vendors, source, loading } = useVendorsList(user?.id);
  const isDemoSource = source === 'demo';

  useSetPageHeader(
    'ספקי תחזוקה',
    isDemoSource ? 'רשימת דמו — ללא סנכרון לשרת' : 'ספקים מהמערכת',
  );

  return (
    <div className="space-y-4" dir="rtl" data-testid="vendors-page">
      <GlobalPortfolioBanner moduleLabel="ספקים" globalPath="/broker/vendors" />
      <BrokerWorkspaceShell
        scope="global"
        scopeDescription={
          isDemoSource ? 'ספקים שמורים לדוגמה ב-MVP התחזוקה' : 'ספקים שמורים בחשבון הניהול'
        }
        loading={loading}
        filters={null}
        actions={
          <Link
            to="/broker/properties"
            className="inline-flex min-h-10 h-10 items-center justify-center rounded-xl border border-border px-3 text-sm hover:bg-muted"
          >
            חזרה לנכסים
          </Link>
        }
        kpis={null}
      >
        {isDemoSource ? (
          <p className="rounded-xl border border-dashed border-warning/40 bg-warning/5 px-4 py-3 text-sm text-meta">
            נתונים מקומיים לצורך עיצוב ו-UAT — אין יצירת ספק ב-DB.
          </p>
        ) : (
          <p className="rounded-xl border border-dashed border-primary/30 bg-primary/5 px-4 py-3 text-sm text-meta">
            מקור: טבלת vendors (מיגרציה מוחזקת — יש לפרוס לפני שימוש בפרודקשן).
          </p>
        )}
        <ul className="grid gap-3 sm:grid-cols-2">
          {vendors.map((vendor) => (
            <li key={vendor.id}>
              <Card className="h-full transition-colors hover:border-primary/40">
                <CardContent className="space-y-3 pt-6">
                  <div className="flex items-start justify-between gap-2">
                    <VendorIcon />
                    <Badge variant="outline">{vendor.trade}</Badge>
                  </div>
                  <p className="text-lg font-semibold">{vendor.name}</p>
                  <p className="flex items-center gap-2 text-sm text-meta">
                    <Phone className="h-4 w-4" aria-hidden />
                    {vendor.phone}
                  </p>
                  <p className="flex items-center gap-1 text-sm">
                    <Star className="h-4 w-4 text-warning" aria-hidden />
                    <span className="tabular-nums font-medium">{vendor.rating.toFixed(1)}</span>
                    <span className="text-meta">{isDemoSource ? 'דירוג דמו' : 'דירוג'}</span>
                  </p>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      </BrokerWorkspaceShell>
    </div>
  );
}

function VendorIcon() {
  return (
    <span className="grid h-10 w-10 place-items-center rounded-xl bg-primary/15 text-primary">
      <Wrench className="h-5 w-5" aria-hidden />
    </span>
  );
}