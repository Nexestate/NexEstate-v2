import { FileText, Inbox, ScrollText } from 'lucide-react';
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import { useSetPageHeader } from '../../contexts/PageHeaderContext';
import { isTenantOutboundEmailUiEnabled } from '../../lib/productCapabilities';
import { buildTenantPortalInbox } from '../../lib/tenantPortal/mergePortalMessages';
import {
  TENANT_PORTAL_DEMO_DOCUMENTS,
  TENANT_PORTAL_DEMO_LEASE,
  TENANT_PORTAL_DEMO_PROFILE,
} from '../../lib/tenantPortal/demoPortalData';
import { formatCurrency } from '../../lib/utils';

const fmtDate = (iso: string) => new Date(iso).toLocaleString('he-IL');

export function TenantPortalPage() {
  useSetPageHeader('פורטל השוכר', 'קריאה בלבד — נתוני דמו');

  const inbox = useMemo(() => buildTenantPortalInbox(), []);

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-6 pb-16" dir="rtl" data-testid="tenant-portal-page">
      <p className="rounded-xl border border-dashed border-primary/40 bg-primary/5 px-4 py-3 text-sm text-meta">
        תצוגת MVP לשוכר — ללא שליחת מייל
        {isTenantOutboundEmailUiEnabled() ? '' : ' (מייל כבוי במוצר)'} · מנהלים יכולים לצפות כתצוגה מקדימה.
      </p>

      <Card>
        <CardHeader>
          <CardTitle>{TENANT_PORTAL_DEMO_PROFILE.tenantName}</CardTitle>
          <p className="text-meta text-sm">{TENANT_PORTAL_DEMO_PROFILE.managerLabel}</p>
        </CardHeader>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center gap-2">
          <ScrollText className="h-5 w-5 text-primary" />
          <CardTitle>החוזה שלי</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p>
            <span className="text-meta">נכס: </span>
            {TENANT_PORTAL_DEMO_LEASE.propertyTitle} · {TENANT_PORTAL_DEMO_LEASE.unitLabel}
          </p>
          <p>
            <span className="text-meta">שכירות חודשית: </span>
            {formatCurrency(TENANT_PORTAL_DEMO_LEASE.monthlyRent)}
          </p>
          <p>
            <span className="text-meta">סיום חוזה: </span>
            {fmtDate(TENANT_PORTAL_DEMO_LEASE.endsAt)}
          </p>
          <Badge variant={TENANT_PORTAL_DEMO_LEASE.status === 'active' ? 'success' : 'warning'}>
            {TENANT_PORTAL_DEMO_LEASE.status === 'active' ? 'פעיל' : 'מסתיים בקרוב'}
          </Badge>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center gap-2">
          <Inbox className="h-5 w-5 text-primary" />
          <CardTitle>הודעות</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="space-y-3">
            {inbox.map((msg) => (
              <li key={msg.id} className="rounded-xl border border-border px-4 py-3">
                <p className="font-medium">{msg.subject}</p>
                <p className="text-meta text-xs">{fmtDate(msg.sentAt)} · באפליקציה</p>
                <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{msg.body}</p>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center gap-2">
          <FileText className="h-5 w-5 text-primary" />
          <CardTitle>מסמכים</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="space-y-2">
            {TENANT_PORTAL_DEMO_DOCUMENTS.map((doc) => (
              <li key={doc.label} className="flex items-center justify-between rounded-lg border border-border/80 px-3 py-2 text-sm">
                <span>{doc.label}</span>
                <Badge variant={doc.status === 'uploaded' ? 'success' : 'outline'}>
                  {doc.status === 'uploaded' ? 'קיים' : 'חסר'}
                </Badge>
              </li>
            ))}
          </ul>
          <p className="text-meta mt-3 text-xs">העלאה ועריכה זמינות למנהל בדשבורד הנכס בלבד.</p>
        </CardContent>
      </Card>

      <Link to="/broker" className="text-sm text-primary hover:underline">
        חזרה לממשק הניהול
      </Link>
    </div>
  );
}