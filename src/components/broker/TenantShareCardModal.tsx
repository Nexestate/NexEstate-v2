import { useCallback, useEffect, useMemo, useState } from 'react';
import { Copy, Link2, Printer } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import type { Lease, Payment, Tenant } from '../../types/domain';
import { isTenantSecureShareEnabled, isTenantSharePrintEnabled } from '../../lib/productCapabilities';
import {
  TENANT_SHARE_SECTION_LABELS,
  buildLocalTenantCardSnapshot,
  printTenantCard,
  type TenantShareSection,
} from '../../lib/tenantCardSnapshot';
import {
  TENANT_CARD_SHARE_STATE_LABELS,
  createTenantCardShare,
  fetchTenantCardShares,
  revokeTenantCardShare,
  tenantCardShareState,
  tenantCardShareUrl,
  type TenantCardShareRow,
} from '../../lib/services/tenantCardSharesService';
import { useToast } from '../../contexts/ToastContext';
import { TenantCardSnapshotView } from '../property/TenantCardSnapshotView';

export type { TenantShareSection } from '../../lib/tenantCardSnapshot';

type TenantShareCardModalProps = {
  open: boolean;
  onClose: () => void;
  tenant: Tenant;
  leases: Lease[];
  payments?: Payment[];
  propertyTitles: Record<string, string>;
};

const EXPIRY_OPTIONS = [1, 3, 7, 14, 30];

export function TenantShareCardModal({ open, onClose, tenant, leases, payments, propertyTitles }: TenantShareCardModalProps) {
  const { toast } = useToast();
  const secureShare = isTenantSecureShareEnabled();
  const printEnabled = isTenantSharePrintEnabled();
  const [sections, setSections] = useState<TenantShareSection[]>(['profile', 'contact', 'units']);
  const [expiresInDays, setExpiresInDays] = useState(7);
  const [recipientEmail, setRecipientEmail] = useState('');
  const [creating, setCreating] = useState(false);
  const [createdUrl, setCreatedUrl] = useState<string | null>(null);
  const [shares, setShares] = useState<TenantCardShareRow[]>([]);

  const snapshot = useMemo(
    () => buildLocalTenantCardSnapshot({ tenant, leases, payments, propertyTitles, sections }),
    [tenant, leases, payments, propertyTitles, sections],
  );

  const loadShares = useCallback(() => {
    if (!secureShare) return;
    fetchTenantCardShares(tenant.id)
      .then(setShares)
      .catch(() => setShares([]));
  }, [secureShare, tenant.id]);

  useEffect(() => {
    if (open) {
      setCreatedUrl(null);
      loadShares();
    }
  }, [open, loadShares]);

  const toggle = (id: TenantShareSection) => {
    setSections((prev) => (prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]));
  };

  const handleCreate = async () => {
    setCreating(true);
    try {
      const res = await createTenantCardShare({ tenantId: tenant.id, sections, expiresInDays, recipientEmail });
      const url = tenantCardShareUrl(res.token);
      setCreatedUrl(url);
      await navigator.clipboard?.writeText(url).catch(() => undefined);
      toast({ variant: 'success', title: 'נוצר קישור מאובטח' });
      loadShares();
    } catch (e) {
      toast({ variant: 'error', title: e instanceof Error ? e.message : 'יצירת הקישור נכשלה' });
    } finally {
      setCreating(false);
    }
  };

  const handleRevoke = async (id: string) => {
    try {
      await revokeTenantCardShare(id);
      toast({ variant: 'success', title: 'הקישור בוטל' });
      loadShares();
    } catch (e) {
      toast({ variant: 'error', title: e instanceof Error ? e.message : 'ביטול נכשל' });
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="שיתוף כרטיס שוכר" size="lg">
      <div className="max-h-[75vh] space-y-4 overflow-y-auto text-sm">
        <p className="text-muted-foreground">
          בחרו מה ייכלל. ת״ז, פרטי בנק ומסמכים אינם נכללים לעולם. אין קישור ציבורי פתוח לכרטיס המלא.
        </p>
        <ul className="grid gap-2 sm:grid-cols-2">
          {(Object.keys(TENANT_SHARE_SECTION_LABELS) as TenantShareSection[]).map((id) => (
            <li key={id}>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={sections.includes(id)} onChange={() => toggle(id)} className="rounded border-border" />
                {TENANT_SHARE_SECTION_LABELS[id]}
              </label>
            </li>
          ))}
        </ul>

        <div className="rounded-xl border border-border bg-muted/20 p-3">
          <p className="mb-2 text-xs font-semibold text-muted-foreground">תצוגה מקדימה</p>
          <TenantCardSnapshotView snapshot={snapshot} compact />
        </div>

        <div className="flex flex-wrap gap-2">
          {printEnabled ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => printTenantCard(snapshot) || toast({ variant: 'error', title: 'החלון נחסם על ידי הדפדפן' })}
              disabled={!sections.length}
            >
              <Printer className="h-4 w-4" />
              הפקת PDF להדפסה
            </Button>
          ) : null}
        </div>

        {secureShare ? (
          <div className="space-y-3 rounded-xl border border-border/80 p-3">
            <p className="font-medium">קישור מאובטח עם תוקף</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1">
                <span className="text-xs text-muted-foreground">תוקף</span>
                <select
                  name="share-expiry"
                  className="flex h-10 w-full rounded-xl border border-border bg-muted/50 px-3"
                  value={expiresInDays}
                  onChange={(e) => setExpiresInDays(Number(e.target.value))}
                >
                  {EXPIRY_OPTIONS.map((d) => (
                    <option key={d} value={d}>
                      {d === 1 ? 'יום אחד' : `${d} ימים`}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-xs text-muted-foreground">הגבלה למשתמש רשום (אופציונלי)</span>
                <input
                  name="share-recipient"
                  type="email"
                  dir="ltr"
                  className="flex h-10 w-full rounded-xl border border-border bg-muted/50 px-3"
                  placeholder="user@example.com"
                  value={recipientEmail}
                  onChange={(e) => setRecipientEmail(e.target.value)}
                />
              </label>
            </div>
            <Button type="button" onClick={() => void handleCreate()} disabled={creating || !sections.length}>
              <Link2 className="h-4 w-4" />
              {creating ? 'יוצר…' : 'יצירת קישור מאובטח'}
            </Button>
            {createdUrl ? (
              <div className="flex items-center gap-2 rounded-lg bg-success/10 p-2">
                <code dir="ltr" className="flex-1 truncate text-xs" data-testid="tenant-share-url">
                  {createdUrl}
                </code>
                <Button type="button" size="sm" variant="ghost" aria-label="העתקת קישור" onClick={() => void navigator.clipboard?.writeText(createdUrl)}>
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
            ) : null}
            {createdUrl ? (
              <p className="text-xs text-muted-foreground">הקישור מוצג פעם אחת בלבד — העתיקו אותו עכשיו.</p>
            ) : null}

            <div>
              <p className="mb-2 text-xs font-semibold text-muted-foreground">היסטוריית שיתופים ({shares.length})</p>
              {shares.length === 0 ? (
                <p className="text-xs text-muted-foreground">לא נוצרו קישורים.</p>
              ) : (
                <ul className="space-y-2" data-testid="tenant-share-history">
                  {shares.map((s) => {
                    const state = tenantCardShareState(s);
                    return (
                      <li key={s.id} data-share-id={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/60 px-3 py-2 text-xs">
                        <div>
                          <p>
                            {new Date(s.created_at).toLocaleString('he-IL')} · {s.sections.map((x) => TENANT_SHARE_SECTION_LABELS[x]).join(', ')}
                          </p>
                          <p className="text-muted-foreground">
                            תוקף עד {new Date(s.expires_at).toLocaleDateString('he-IL')} · צפיות {s.view_count}/{s.max_views}
                            {s.recipient_email ? ` · מוגבל ל-${s.recipient_email}` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant={state === 'active' ? 'success' : 'outline'}>{TENANT_CARD_SHARE_STATE_LABELS[state]}</Badge>
                          {state === 'active' ? (
                            <Button type="button" size="sm" variant="outline" onClick={() => void handleRevoke(s.id)}>
                              ביטול קישור
                            </Button>
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            קישור מאובטח עם תוקף יופעל לאחר פריסת תשתית — בינתיים ניתן להפיק PDF מקומי בלבד.
          </p>
        )}

        <div className="flex justify-end">
          <Button type="button" variant="outline" onClick={onClose}>
            סגירה
          </Button>
        </div>
      </div>
    </Modal>
  );
}
