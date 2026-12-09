import type { Lease, Payment, Tenant } from '../types/domain';
import { TENANT_STATUS_LABELS, TENANT_TYPE_LABELS } from '../types/domain';

export type TenantShareSection =
  | 'profile'
  | 'contact'
  | 'units'
  | 'leases_summary'
  | 'financial_summary'
  | 'notes';

export const TENANT_SHARE_SECTION_LABELS: Record<TenantShareSection, string> = {
  profile: 'פרטי שוכר',
  contact: 'פרטי קשר',
  units: 'נכסים ויחידות',
  leases_summary: 'סיכום חוזים (ללא מסמכים חתומים)',
  financial_summary: 'סיכום פיננסי (מצומצם)',
  notes: 'הערות פנימיות',
};

/** Same shape as `build_tenant_card_snapshot` (server) so preview, PDF and shared page render identically. */
export type TenantCardSnapshot = {
  display_name: string;
  generated_at: string;
  profile?: { tenant_type?: string | null; status?: string | null; company_name?: string | null; contact_name?: string | null };
  contact?: { phone?: string | null; email?: string | null; city?: string | null };
  units?: { property?: string | null; address?: string | null; city?: string | null; unit?: string | null }[];
  leases_summary?: { start_date: string; end_date: string; is_active: boolean }[];
  financial_summary?: { monthly_rent_total: number; active_leases: number; overdue_count: number; overdue_amount: number };
  notes?: string | null;
  expires_at?: string;
};

export function buildLocalTenantCardSnapshot(input: {
  tenant: Tenant;
  leases: Lease[];
  payments?: Payment[];
  propertyTitles: Record<string, string>;
  sections: TenantShareSection[];
}): TenantCardSnapshot {
  const { tenant: t, leases, payments = [], propertyTitles, sections } = input;
  const has = (s: TenantShareSection) => sections.includes(s);
  const active = leases.filter((l) => l.is_active);
  const overdue = payments.filter((p) => p.status === 'overdue');
  return {
    display_name: t.tenant_type === 'company' && t.company_name?.trim() ? t.company_name.trim() : t.full_name,
    generated_at: new Date().toISOString(),
    ...(has('profile') && {
      profile: { tenant_type: t.tenant_type, status: t.status, company_name: t.company_name, contact_name: t.contact_name },
    }),
    ...(has('contact') && { contact: { phone: t.phone, email: t.email, city: null } }),
    ...(has('units') && {
      units: active.map((l) => ({
        property: l.property_title ?? propertyTitles[l.property_id] ?? null,
        address: null,
        city: null,
        unit: l.unit_number ?? null,
      })),
    }),
    ...(has('leases_summary') && {
      leases_summary: leases.map((l) => ({ start_date: l.start_date, end_date: l.end_date, is_active: l.is_active })),
    }),
    ...(has('financial_summary') && {
      financial_summary: {
        monthly_rent_total: active.reduce((s, l) => s + (l.monthly_rent ?? 0), 0),
        active_leases: active.length,
        overdue_count: overdue.length,
        overdue_amount: overdue.reduce((s, p) => s + p.amount, 0),
      },
    }),
    ...(has('notes') && { notes: t.notes ?? null }),
  };
}

function esc(value: unknown): string {
  return String(value ?? '—').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

const date = (d: string) => new Date(d).toLocaleDateString('he-IL');
const money = (n: number) => `₪${Math.round(n).toLocaleString('he-IL')}`;

function typeLabel(v?: string | null) {
  return v ? (TENANT_TYPE_LABELS as Record<string, string>)[v] ?? v : '—';
}
function statusLabel(v?: string | null) {
  return v ? (TENANT_STATUS_LABELS as Record<string, string>)[v] ?? v : '—';
}

export function tenantCardRows(s: TenantCardSnapshot): { title: string; rows: [string, string][] }[] {
  const out: { title: string; rows: [string, string][] }[] = [];
  if (s.profile) {
    out.push({
      title: TENANT_SHARE_SECTION_LABELS.profile,
      rows: [
        ['סוג', typeLabel(s.profile.tenant_type)],
        ['סטטוס', statusLabel(s.profile.status)],
        ...(s.profile.company_name ? ([['חברה', s.profile.company_name]] as [string, string][]) : []),
        ...(s.profile.contact_name ? ([['איש קשר', s.profile.contact_name]] as [string, string][]) : []),
      ],
    });
  }
  if (s.contact) {
    out.push({
      title: TENANT_SHARE_SECTION_LABELS.contact,
      rows: [
        ['טלפון', s.contact.phone ?? '—'],
        ['דוא״ל', s.contact.email ?? '—'],
        ['עיר', s.contact.city ?? '—'],
      ],
    });
  }
  if (s.units) {
    out.push({
      title: TENANT_SHARE_SECTION_LABELS.units,
      rows: s.units.length
        ? s.units.map((u) => [u.property ?? '—', [u.unit ? `יח׳ ${u.unit}` : null, u.address, u.city].filter(Boolean).join(' · ') || '—'])
        : [['—', 'אין יחידות פעילות']],
    });
  }
  if (s.leases_summary) {
    out.push({
      title: TENANT_SHARE_SECTION_LABELS.leases_summary,
      rows: s.leases_summary.length
        ? s.leases_summary.map((l) => [`${date(l.start_date)} – ${date(l.end_date)}`, l.is_active ? 'פעיל' : 'הסתיים'])
        : [['—', 'אין חוזים']],
    });
  }
  if (s.financial_summary) {
    const f = s.financial_summary;
    out.push({
      title: TENANT_SHARE_SECTION_LABELS.financial_summary,
      rows: [
        ['חוזים פעילים', String(f.active_leases)],
        ['שכ״ד חודשי (חוזי)', money(Number(f.monthly_rent_total))],
        ['תשלומים באיחור', `${f.overdue_count} (${money(Number(f.overdue_amount))})`],
      ],
    });
  }
  if (s.notes !== undefined) {
    out.push({ title: TENANT_SHARE_SECTION_LABELS.notes, rows: [['', s.notes?.trim() || '—']] });
  }
  return out;
}

/** Printable HTML (browser "Save as PDF"). Not an official or tax document. */
export function buildTenantCardPrintHtml(s: TenantCardSnapshot): string {
  const sections = tenantCardRows(s)
    .map(
      (sec) => `<section><h2>${esc(sec.title)}</h2><table>${sec.rows
        .map(([k, v]) => `<tr>${k ? `<th>${esc(k)}</th>` : ''}<td${k ? '' : ' colspan="2" class="pre"'}>${esc(v)}</td></tr>`)
        .join('')}</table></section>`,
    )
    .join('');
  return `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><title>כרטיס שוכר — ${esc(s.display_name)}</title>
<style>
  @page { size: A4; margin: 18mm; }
  body { font-family: Arial, 'Segoe UI', sans-serif; color: #0f172a; margin: 0; }
  header { border-bottom: 3px solid #3b82f6; padding-bottom: 12px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: flex-end; }
  header h1 { margin: 0; font-size: 22px; }
  header .brand { color: #3b82f6; font-weight: 700; font-size: 14px; }
  .meta { color: #64748b; font-size: 12px; margin-top: 4px; }
  section { margin-bottom: 16px; break-inside: avoid; }
  h2 { font-size: 14px; color: #1e3a8a; background: #eff6ff; padding: 6px 10px; border-radius: 6px; margin: 0 0 6px; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th { text-align: right; width: 35%; color: #475569; font-weight: 600; padding: 6px 10px; border-bottom: 1px solid #e2e8f0; }
  td { padding: 6px 10px; border-bottom: 1px solid #e2e8f0; }
  td.pre { white-space: pre-wrap; }
  footer { margin-top: 24px; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; padding-top: 8px; }
</style></head><body>
<header><div><h1>כרטיס שוכר — ${esc(s.display_name)}</h1><div class="meta">הופק ב-${esc(new Date(s.generated_at).toLocaleString('he-IL'))}</div></div><div class="brand">NexEstate</div></header>
${sections}
<footer>מסמך מידע פנימי בלבד — אינו מסמך רשמי, חשבונאי או משפטי. אין להעביר לגורמים שאינם מורשים.</footer>
</body></html>`;
}

export function printTenantCard(s: TenantCardSnapshot): boolean {
  const w = window.open('', '_blank');
  if (!w) return false;
  w.opener = null;
  w.document.write(buildTenantCardPrintHtml(s));
  w.document.close();
  w.focus();
  w.print();
  return true;
}
