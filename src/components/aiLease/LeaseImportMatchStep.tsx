import type { ReactNode } from 'react';
import { Building2, FileText, UserRound } from 'lucide-react';
import type { AiLeaseQueueItem } from '../../lib/aiLease/mockProcessingPipeline';
import { tenantCompanyNumberWarning } from '../../lib/aiLease/tenantHintPresentation';
import { buildKeyFacts, buildTenantIdentity } from '../../lib/aiLease/leaseImportKeyFacts';
import { cn } from '../../lib/utils';

function Zone({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-border/70 p-3">
      <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-foreground">
        {icon}
        {title}
      </h2>
      {children}
    </section>
  );
}

function TenantZone({ item, systemTenantLabel }: { item: AiLeaseQueueItem; systemTenantLabel?: string | null }) {
  const hint = item.extraction!.tenant_hint;
  const id = buildTenantIdentity(hint, systemTenantLabel);
  const hpWarning = tenantCompanyNumberWarning(hint);
  return (
    <dl className="grid gap-3 text-[15px] sm:grid-cols-2">
      <div>
        <dt className="text-sm text-muted-foreground">
          {id.kind === 'company' ? 'החברה השוכרת (לפי החוזה)' : 'השוכר (לפי החוזה)'}
        </dt>
        <dd className="text-lg font-semibold">{id.legalName ?? 'לא זוהה שוכר במסמך'}</dd>
        {id.registrationNumber ? (
          <dd className="text-muted-foreground">
            {id.registrationLabel} {id.registrationNumber}
          </dd>
        ) : null}
        {hpWarning ? <dd className="mt-1 text-sm text-warning">{hpWarning}</dd> : null}
      </div>
      <div className="space-y-1">
        {id.contactName ? (
          <p>
            <span className="text-sm text-muted-foreground">איש קשר: </span>
            {id.contactName}
          </p>
        ) : null}
        {id.signatoryName ? (
          <p>
            <span className="text-sm text-muted-foreground">מורשה חתימה: </span>
            {id.signatoryName}
          </p>
        ) : null}
        <p>
          <span className="text-sm text-muted-foreground">רשומה במערכת: </span>
          {systemTenantLabel?.trim() || 'טרם נבחרה'}
        </p>
      </div>
      {id.systemRecordNoteHe ? (
        <p className="rounded-lg border border-warning/40 bg-warning/5 px-3 py-2 text-sm sm:col-span-2" role="note">
          {id.systemRecordNoteHe}
        </p>
      ) : null}
    </dl>
  );
}

function KeyFactsZone({ item }: { item: AiLeaseQueueItem }) {
  const facts = buildKeyFacts(item.extraction!);
  return (
    <>
      <ul className="grid grid-cols-2 gap-2 lg:grid-cols-3">
        {facts.map((f) => (
          <li
            key={f.key}
            className={cn(
              'rounded-lg border px-3 py-2',
              f.origin === 'computed' ? 'border-warning/40' : 'border-border',
              f.origin === 'missing' && 'border-dashed',
            )}
          >
            <p className="text-sm text-muted-foreground">{f.labelHe}</p>
            <p className={cn('text-base font-semibold', !f.value && 'font-normal text-muted-foreground')}>
              {f.value ?? 'לא זוהה'}
            </p>
            {f.value ? (
              <p className={cn('text-xs', f.origin === 'computed' ? 'text-warning' : 'text-muted-foreground')}>
                {f.origin === 'computed' ? 'מחושב' : 'כתוב בחוזה'}
              </p>
            ) : null}
          </li>
        ))}
      </ul>
      {facts.filter((f) => f.noteHe).map((f) => (
        <p key={f.key} className="mt-2 text-sm text-muted-foreground">
          {f.noteHe}
        </p>
      ))}
      <p className="mt-2 text-sm text-muted-foreground">שאר פרטי החוזה יוצגו בשלב הבדיקה.</p>
    </>
  );
}

export function LeaseImportMatchStep({
  item,
  systemTenantLabel,
  children,
}: {
  item: AiLeaseQueueItem;
  systemTenantLabel?: string | null;
  /** Property / unit / tenant selection controls. */
  children: ReactNode;
}) {
  if (!item.extraction) return <>{children}</>;
  return (
    <div className="space-y-4" data-testid="lease-match-step">
      <Zone icon={<UserRound className="h-5 w-5 text-primary" aria-hidden />} title="פרטי השוכר">
        <TenantZone item={item} systemTenantLabel={systemTenantLabel} />
      </Zone>
      <Zone icon={<Building2 className="h-5 w-5 text-primary" aria-hidden />} title="שיוך שוכר, נכס ויחידה">
        <p className="mb-3 text-sm text-muted-foreground">
          בחרו את הרשומות במערכת. נתונים מהמערכת מוצגים בנפרד מהנתונים שבחוזה, ושום רשומה לא משתנה בלי אישור.
        </p>
        {children}
      </Zone>
      <Zone icon={<FileText className="h-5 w-5 text-primary" aria-hidden />} title="נתונים מרכזיים מהחוזה">
        <KeyFactsZone item={item} />
      </Zone>
    </div>
  );
}
