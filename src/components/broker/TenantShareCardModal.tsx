import { useMemo, useState } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import type { Lease, Tenant } from '../../types/domain';
import { isTenantSecureShareEnabled, isTenantSharePrintEnabled } from '../../lib/productCapabilities';
import type { TenantShareSection } from '../../lib/tenantCardShare';

export type { TenantShareSection };

const SECTION_LABELS: Record<TenantShareSection, string> = {
  profile: 'פרטי שוכר',
  contact: 'פרטי קשר',
  units: 'נכסים ויחידות',
  leases_summary: 'סיכום חוזים (ללא מסמכים חתומים)',
  financial_summary: 'סיכום פיננסי (מצומצם)',
  notes: 'הערות פנימיות',
};

type TenantShareCardModalProps = {
  open: boolean;
  onClose: () => void;
  tenant: Tenant;
  leases: Lease[];
  propertyTitles: Record<string, string>;
  onInternalShare?: (payload: {
    sections: TenantShareSection[];
    previewText: string;
    recipientEmail: string;
  }) => void | Promise<void>;
};

function tenantDisplayName(t: Tenant): string {
  return t.tenant_type === 'company' && t.company_name?.trim() ? t.company_name.trim() : t.full_name;
}

export function TenantShareCardModal({
  open,
  onClose,
  tenant,
  leases,
  propertyTitles,
  onInternalShare,
}: TenantShareCardModalProps) {
  const secureShare = isTenantSecureShareEnabled();
  const printEnabled = isTenantSharePrintEnabled();
  const [sections, setSections] = useState<TenantShareSection[]>(['profile', 'contact', 'units']);
  const [internalEmail, setInternalEmail] = useState('');

  const toggle = (id: TenantShareSection) => {
    setSections((prev) => (prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]));
  };

  const previewText = useMemo(() => {
    const lines: string[] = [`כרטיס שוכר — ${tenantDisplayName(tenant)}`, ''];
    if (sections.includes('profile')) {
      lines.push('## פרופיל', `סוג: ${tenant.tenant_type}`, `סטטוס: ${tenant.status ?? '—'}`, '');
    }
    if (sections.includes('contact')) {
      lines.push('## קשר', tenant.phone ? `טלפון: ${tenant.phone}` : '', tenant.email ? `דוא״ל: ${tenant.email}` : '', '');
    }
    if (sections.includes('units')) {
      lines.push('## יחידות');
      leases.forEach((l) => {
        const title = l.property_id ? propertyTitles[l.property_id] ?? l.property_id : '—';
        lines.push(`- ${title} · יח׳ ${l.unit_number ?? '—'}`);
      });
      lines.push('');
    }
    if (sections.includes('leases_summary')) {
      lines.push('## חוזים', `מספר חוזים: ${leases.length}`, '(ללא מסמכי זיהוי / חתימות)');
      lines.push('');
    }
    if (sections.includes('financial_summary')) {
      lines.push('## פיננסי', 'סיכום בלבד — ללא פרטי תשלום מלאים');
      lines.push('');
    }
    if (sections.includes('notes')) {
      lines.push('## הערות', tenant.notes?.trim() || '—');
    }
    return lines.filter(Boolean).join('\n');
  }, [sections, tenant, leases, propertyTitles]);

  const printPdf = () => {
    const w = window.open('', '_blank', 'noopener,noreferrer');
    if (!w) return;
    w.document.write(`<pre dir="rtl" style="font-family:system-ui;padding:24px">${previewText.replace(/</g, '&lt;')}</pre>`);
    w.document.close();
    w.print();
  };

  return (
    <Modal open={open} onClose={onClose} title="שיתוף כרטיס שוכר">
      <div className="space-y-4 text-sm">
        <p className="text-muted-foreground">בחרו מה ייכלל. אין קישור ציבורי פתוח — שיתוף פנימי או PDF.</p>
        <ul className="space-y-2">
          {(Object.keys(SECTION_LABELS) as TenantShareSection[]).map((id) => (
            <li key={id}>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={sections.includes(id)}
                  onChange={() => toggle(id)}
                  className="rounded border-border"
                />
                {SECTION_LABELS[id]}
              </label>
            </li>
          ))}
        </ul>
        <div className="rounded-xl border border-border bg-muted/20 p-3">
          <pre className="max-h-40 overflow-y-auto whitespace-pre-wrap font-sans text-xs">{previewText}</pre>
        </div>
        {secureShare ? (
          <div className="space-y-2">
            <label className="font-medium">שיתוף פנימי (דוא״ל משתמש מורשה)</label>
            <input
              className="flex h-10 w-full rounded-xl border border-border px-3"
              placeholder="user@example.com"
              value={internalEmail}
              onChange={(e) => setInternalEmail(e.target.value)}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!internalEmail.trim() || !sections.length}
              onClick={() => void onInternalShare?.({ sections, previewText, recipientEmail: internalEmail.trim() })}
            >
              שיתוף פנימי
            </Button>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            שיתוף פנימי עם קישור מאובטח יופעל לאחר פריסת תשתית — בינתיים ניתן להפיק PDF מקומי בלבד.
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {printEnabled ? (
            <Button type="button" onClick={printPdf} disabled={!sections.length}>
              הפקת PDF (הדפסה מקומית)
            </Button>
          ) : null}
          <Button type="button" variant="outline" onClick={onClose}>
            סגירה
          </Button>
        </div>
      </div>
    </Modal>
  );
}