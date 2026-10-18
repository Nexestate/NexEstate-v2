import type { Tenant } from '../types/domain';

type TenantLabelFields = Pick<Tenant, 'full_name'> & {
  phone?: string;
  unit_number?: string;
  id_number?: string;
  company_name?: string;
};

export function stripUnitDisplaySuffix(label: string): string {
  return label.replace(/\s*\([^)]*\)\s*$/, '').trim();
}

export function normalizeTenantName(name: string): string {
  return name.replace(/\s+/g, ' ').trim().toLowerCase();
}

/** One row per tenant id; collapse duplicate imports (same name + phone). */
export function prepareTenantsForUnitPicker(tenants: Tenant[]): Tenant[] {
  const byId = new Map<string, Tenant>();
  for (const t of tenants) {
    if (t.id.startsWith('__unit__')) continue;
    if (!byId.has(t.id)) byId.set(t.id, t);
  }

  const byNamePhone = new Map<string, Tenant>();
  for (const t of byId.values()) {
    const key = `${normalizeTenantName(t.full_name)}|${(t.phone ?? '').trim()}`;
    const existing = byNamePhone.get(key);
    if (!existing) {
      byNamePhone.set(key, t);
      continue;
    }
    const score = (x: Tenant) => (x.lease_id ? 2 : 0) + (x.unit_id ? 1 : 0);
    if (score(t) > score(existing)) byNamePhone.set(key, t);
  }

  return [...byNamePhone.values()].sort((a, b) => a.full_name.localeCompare(b.full_name, 'he'));
}

export function tenantPickerLabel(t: TenantLabelFields, duplicateNames: Set<string>): string {
  let label = t.full_name;
  if (t.company_name && t.company_name !== t.full_name) {
    label += ` · ${t.company_name}`;
  }
  if (duplicateNames.has(normalizeTenantName(t.full_name))) {
    if (t.phone?.trim()) label += ` (${t.phone.trim()})`;
    else if (t.unit_number) label += ` (יח׳ ${t.unit_number})`;
    else if (t.id_number?.trim()) label += ` (ת.ז. ${t.id_number.trim()})`;
  }
  return label;
}

export function duplicateNameKeys(tenants: TenantLabelFields[]): Set<string> {
  const counts = new Map<string, number>();
  for (const t of tenants) {
    const k = normalizeTenantName(t.full_name);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return new Set([...counts.entries()].filter(([, n]) => n > 1).map(([k]) => k));
}
