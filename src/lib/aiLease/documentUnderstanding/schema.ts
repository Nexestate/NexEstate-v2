/** Canonical JSON contract for any document-understanding provider. */
export const LEASE_UNDERSTANDING_SCHEMA_VERSION = 1;

export const CRITICAL_LEASE_FIELDS = [
  'tenant_hint.display_name',
  'tenant_hint.company_number',
  'tenant_hint.id_number',
  'fields.start_date',
  'fields.end_date',
  'fields.monthly_rent',
  'fields.include_vat',
  'fields.unit_number',
] as const;

export type CriticalLeaseField = (typeof CRITICAL_LEASE_FIELDS)[number];

export type LeaseUnderstandingJson = {
  schemaVersion: typeof LEASE_UNDERSTANDING_SCHEMA_VERSION;
  providerId: string;
  parties: {
    tenantName: string | null;
    companyNumber: string | null;
    idNumber: string | null;
    contactName: string | null;
  };
  terms: {
    startDate: string | null;
    endDate: string | null;
    monthlyRent: number | null;
    vatMode: 'added_on_top' | 'included_in_rent' | 'not_charged' | 'not_stated' | null;
  };
  sources: Array<{ field: string; page: number | null; snippet: string | null }>;
};
