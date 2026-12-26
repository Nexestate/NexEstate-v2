export type LeadStatus = 'new' | 'contacted' | 'qualified' | 'won' | 'lost';
export type ClientType = 'buyer' | 'seller' | 'investor' | 'renter' | 'landlord';
export type UnitStatus = 'available' | 'occupied' | 'maintenance' | 'reserved';
export type UnitType = 'office' | 'industrial' | 'storage' | 'residential' | 'commercial' | 'other';
export type TenantStatus = 'active' | 'ending' | 'ended';
export type TenantType = 'sole_proprietor' | 'company';
export type TenantRating = 'new' | 'good' | 'excellent' | 'warning' | 'bad';
export type SigningStatus = 'pending' | 'sent' | 'opened' | 'signed' | 'declined' | 'expired' | 'revoked';
export type InviteStatus = 'pending' | 'claimed' | 'cancelled';
export type TaskStatus = 'open' | 'in_progress' | 'done';
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';
export type NotificationSeverity = 'info' | 'warning' | 'critical';
export type NotificationSeverityKind =
  | 'operational'
  | 'planned_maintenance'
  | 'unexpected_outage';
export type AuctionStatus = 'draft' | 'scheduled' | 'active' | 'ended' | 'cancelled';
export type PaymentStatus = 'pending' | 'paid' | 'overdue' | 'cancelled' | 'failed' | 'pending_verification';
export type PaymentMethod = 'check' | 'transfer' | 'cash' | 'credit' | 'direct_debit' | 'bit' | 'recurring' | 'other';
export type PaymentRequestType = 'rent' | 'vaad_bayit' | 'one_off' | 'repair';
export type PaymentProviderType = 'acquiring' | 'invoicing';
export type PaymentProviderVendor = 'grow' | 'tranzila' | 'meshulam' | 'icount' | 'morning' | 'invoice4u';
export type IntegrationStatus = 'disconnected' | 'connected' | 'error';
export type PropertyVisibility = 'private' | 'public' | 'off_market' | 'auction';
export type PropertyKind =
  | 'apartment'
  | 'house'
  | 'office'
  | 'commercial'
  | 'industrial'
  | 'land'
  | 'mixed_use'
  | 'warehouse'
  | 'other';
export type PropertyStatus = 'for_sale' | 'for_rent' | 'sold' | 'rented';
export type PermissionLevel = 'view' | 'edit' | 'admin';

export interface FavoriteProperty {
  id: string;
  title: string;
  city: string;
  address: string;
  price: number;
  kind: string;
  rooms?: number;
  added_at: string;
}

export interface PropertyListing {
  id: string;
  title: string;
  city: string;
  address: string;
  price: number;
  kind: string;
  kindKey?: PropertyKind;
  status: string;
  statusLabel?: string;
  rooms?: number | null;
  area_sqm?: number | null;
}

export interface PropertySearchParams {
  query?: string;
  listingType?: 'sale' | 'rent';
}

export interface Property {
  id: string;
  title: string;
  address: string;
  city: string;
  kind: PropertyKind | string;
  status: PropertyStatus | string;
  visibility?: PropertyVisibility;
  price?: number;
  rooms?: number;
  bathrooms?: number;
  area_sqm?: number;
  floor?: number;
  lat?: number;
  lng?: number;
  description?: string;
  images?: string[];
  auction_sale_consent_at?: string;
  auction_rent_consent_at?: string;
  featured?: boolean;
  broker_id?: string;
  owner_id?: string;
  created_at?: string;
  managed_meta?: Record<string, unknown>;
}

export interface PropertyUnit {
  id: string;
  property_id: string;
  unit_number: string;
  unit_name?: string;
  unit_type?: UnitType;
  area_sqm?: number;
  monthly_rent?: number;
  unit_status: UnitStatus;
  tenant_name?: string;
  tenant_id?: string;
  lease_id?: string;
  floor?: number;
  building?: string;
  rooms?: number;
  bathrooms?: number;
  management_fee?: number;
  amenities?: string[];
  description?: string;
  notes?: string;
}

export interface PropertyWithUnits extends Property {
  units: PropertyUnit[];
  totalUnits: number;
  occupiedUnits: number;
  monthlyIncome: number;
}

export interface Lead {
  id: string;
  broker_id?: string;
  property_id?: string;
  property_title?: string;
  full_name: string;
  email?: string;
  phone: string;
  status: LeadStatus;
  source?: string;
  interest?: string;
  notes?: string;
  converted_client_id?: string;
  created_at: string;
}

export interface Client {
  id: string;
  broker_id?: string;
  full_name: string;
  type: ClientType;
  email?: string;
  phone?: string;
  budget_min?: number;
  budget_max?: number;
  preferred_cities?: string[];
  preferred_kinds?: PropertyKind[];
  min_rooms?: number;
  min_area?: number;
  matching_preferences?: Record<string, unknown>;
  linked_property_id?: string;
  notes?: string;
  source?: string;
  created_at: string;
}

export type MatchLevel = 'perfect' | 'high' | 'none';

export interface PropertyLandingPageRow {
  id: string;
  property_id: string;
  broker_id: string;
  slug: string;
  is_active: boolean;
  created_at?: string;
}

export type TenantDocumentFile = {
  requirement_id: string;
  storage_path: string;
  file_name: string;
  uploaded_at: string;
  content_type?: string;
};

export interface Tenant {
  id: string;
  updated_at?: string;
  full_name: string;
  tenant_type?: TenantType;
  company_name?: string;
  company_number?: string;
  contact_name?: string;
  id_number?: string;
  email?: string;
  phone?: string;
  notes?: string;
  document_files?: TenantDocumentFile[];
  status: TenantStatus;
  rating?: TenantRating;
  unit_number?: string;
  /** All active unit numbers when tenant has multiple leases. */
  unit_numbers?: string[];
  property_title?: string;
  property_id?: string;
  /** All properties where this tenant has an active lease or unit link. */
  property_ids?: string[];
  property_titles?: string[];
  unit_id?: string;
  lease_id?: string;
  monthly_rent?: number;
  include_vat?: boolean | null;
  vat_rate?: number | null;
}

/** Optional finance-automation hints (JSON / future columns). Does not alter VAT math. */
export type LeaseFinanceAutomationHints = {
  indexation_review_date?: string;
  lease_option_deadline?: string;
};

export interface Lease {
  id: string;
  updated_at?: string;
  property_id: string;
  property_title?: string;
  unit_id?: string;
  unit_number?: string;
  /** Joined from property_units.monthly_rent for consistent VAT display (not a DB column on leases). */
  unit_monthly_rent?: number | null;
  tenant_id: string;
  tenant_name: string;
  start_date: string;
  end_date: string;
  monthly_rent: number;
  deposit?: number;
  is_active: boolean;
  include_vat?: boolean | null;
  vat_rate?: number | null;
  /** Optional DB column (future): whether monthly_rent includes VAT. */
  monthly_rent_includes_vat?: boolean | null;
  monthly_rent_amount_basis?: 'net' | 'gross' | 'unknown' | null;
  payment_method?: PaymentMethod;
  finance_hints?: LeaseFinanceAutomationHints;
  payment_frequency?: string | null;
  payment_day?: number | null;
  index_linked?: boolean | null;
  special_terms?: string | null;
  notice_period_days?: number | null;
  security_deposit_amount?: number | null;
  security_deposit_details?: string | null;
  terms?: Record<string, unknown> | null;
  terminated_date?: string | null;
}

export interface SigningLink {
  id: string;
  token: string;
  broker_id?: string;
  client_name: string;
  client_phone?: string;
  client_email?: string;
  deal_type?: string;
  agreement_type: string;
  commission_type?: string;
  commission_percent?: number;
  minimum_commission?: number;
  payment_days?: number;
  valid_days?: number;
  property_id?: string;
  property_address?: string;
  property_title?: string;
  property_description?: string;
  exact_address?: string;
  show_address_before_signing?: boolean;
  price?: number;
  hidden_details?: string;
  /** Sanitized delivery status for the public signer (no broker/internal metadata). */
  signer_copy_delivery_status?: string | null;
  status: SigningStatus;
  signed_at?: string;
  expires_at?: string;
  pdf_url?: string;
  broker_name?: string;
  document_title?: string;
  created_at?: string;
  sent_at?: string;
}

export interface PropertyShareRow {
  id: string;
  property_id: string;
  shared_with: string;
  shared_by: string;
  permission_level: PermissionLevel;
  expires_at?: string | null;
  created_at: string;
}

export interface PendingInviteRow {
  id: string;
  property_id: string;
  invited_by: string;
  email: string;
  permission_level: PermissionLevel;
  intended_role: string;
  status: InviteStatus;
  sent_at?: string;
  accepted_at?: string | null;
  expires_at?: string | null;
  created_at: string;
}

/** `won` — ליד שהפך ללקוח או נסגר בהצלחה */
export const LEAD_STATUS_LABELS: Record<LeadStatus, string> = {
  new: 'חדש',
  contacted: 'נוצר קשר',
  qualified: 'מוכשר',
  won: 'הצליח',
  lost: 'נכשל',
};

const LEAD_SOURCE_LABELS: Record<string, string> = {
  marketing_listing: 'מודעה ציבורית',
  broker_profile: 'פרופיל מתווך',
  agency_profile: 'פרופיל משרד',
  website: 'אתר',
};

export function leadSourceLabel(source: string): string {
  return LEAD_SOURCE_LABELS[source] ?? source;
}

export const LEAD_STATUS_COLORS: Record<LeadStatus, string> = {
  new: '#3b82f6',
  contacted: '#f59e0b',
  qualified: '#8b5cf6',
  won: '#10b981',
  lost: '#ef4444',
};

export const CLIENT_TYPE_LABELS: Record<ClientType, string> = {
  buyer: 'קונה',
  seller: 'מוכר',
  investor: 'משקיע',
  renter: 'שוכר',
  landlord: 'משכיר',
};

export const UNIT_STATUS_LABELS: Record<UnitStatus, string> = {
  available: 'פנוי',
  occupied: 'תפוס',
  maintenance: 'תחזוקה',
  reserved: 'שמור',
};

export const TENANT_STATUS_LABELS: Record<TenantStatus, string> = {
  active: 'פעיל',
  ending: 'בסיום',
  ended: 'הסתיים',
};

export interface Task {
  id: string;
  title: string;
  description?: string;
  status: TaskStatus;
  priority: TaskPriority;
  due_date?: string;
  client_name?: string;
  property_id?: string;
  property_title?: string;
  created_at: string;
}

export interface AppNotification {
  id: string;
  type: string;
  title: string;
  message: string;
  severity: NotificationSeverity;
  is_read: boolean;
  link?: string;
  created_at: string;
  /** WP-D Wave 2 metadata (when held migration applied). */
  event_type?: string;
  severity_kind?: NotificationSeverityKind;
  technical_detail?: string;
}

export interface Auction {
  id: string;
  title: string;
  property_title: string;
  start_price: number;
  current_bid?: number;
  status: AuctionStatus;
  starts_at: string;
  ends_at: string;
}

export interface Payment {
  id: string;
  tenant_name: string;
  property_title: string;
  property_id?: string;
  unit_number: string;
  unit_id?: string;
  tenant_id?: string;
  lease_id?: string;
  amount: number;
  due_date: string;
  payment_date?: string;
  status: PaymentStatus;
  payment_method?: PaymentMethod | string;
  payment_type?: PaymentRequestType | string;
  checkout_slug?: string;
  pdf_invoice_url?: string;
  invoice_number?: string;
  transfer_proof_url?: string;
  receipt_number?: string;
  notes?: string;
  paid_at?: string;
}

export interface PaymentIntegration {
  id: string;
  owner_id: string;
  provider_type: PaymentProviderType;
  vendor: PaymentProviderVendor;
  display_name?: string;
  is_active: boolean;
  is_sandbox: boolean;
  status: IntegrationStatus;
  last_error?: string;
  connected_at?: string;
}

export interface OutboundWebhook {
  id: string;
  owner_id: string;
  url: string;
  events: string[];
  is_active: boolean;
  created_at?: string;
}

export interface PaymentSessionResult {
  mode: 'simulate' | 'redirect';
  checkout_slug: string;
  session_id?: string;
  redirect_url?: string;
  vendor?: string | null;
}

export interface InvoiceResult {
  success: boolean;
  invoice_number?: string;
  pdf_invoice_url?: string;
  already_issued?: boolean;
}

export interface PublicPaymentCheckout {
  id: string;
  amount: number;
  due_date?: string;
  payment_type: string;
  payment_status: string;
  notes?: string;
  tenant_name: string;
  property_title: string;
  property_address?: string;
  unit_number?: string;
  manager_name: string;
  bank_name?: string;
  bank_branch?: string;
  bank_account?: string;
  bank_account_holder?: string;
}

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  open: 'פתוח',
  in_progress: 'בתהליך',
  done: 'בוצע',
};

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: 'נמוכה',
  medium: 'בינונית',
  high: 'גבוהה',
  urgent: 'דחוף',
};

export const TASK_PRIORITY_COLORS: Record<TaskPriority, string> = {
  low: '#64748b',
  medium: '#3b82f6',
  high: '#f59e0b',
  urgent: '#ef4444',
};

export const AUCTION_STATUS_LABELS: Record<AuctionStatus, string> = {
  draft: 'טיוטה',
  scheduled: 'מתוכנן',
  active: 'פעיל',
  ended: 'הסתיים',
  cancelled: 'בוטל',
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  pending: 'ממתין',
  paid: 'שולם',
  overdue: 'באיחור',
  cancelled: 'בוטל',
  failed: 'נכשל',
  pending_verification: 'ממתין לאימות',
};

export const PAYMENT_REQUEST_TYPE_LABELS: Record<PaymentRequestType, string> = {
  rent: 'דמי שכירות',
  vaad_bayit: 'ועד בית',
  one_off: 'תשלום חריג',
  repair: 'תיקון',
};

export const TENANT_TYPE_LABELS: Record<TenantType, string> = {
  sole_proprietor: 'עוסק מורשה / יחיד',
  company: 'חברה בע"מ',
};

export const UNIT_TYPE_LABELS: Record<UnitType, string> = {
  office: 'משרד',
  industrial: 'תעשייה',
  storage: 'מחסן',
  residential: 'מגורים',
  commercial: 'מסחרי',
  other: 'אחר',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  check: "צ'ק",
  transfer: 'העברה בנקאית',
  cash: 'מזומן',
  credit: 'כרטיס אשראי',
  direct_debit: 'הוראת קבע',
  bit: 'Bit',
  recurring: 'חיוב חוזר',
  other: 'אחר',
};

export const PAYMENT_PROVIDER_VENDOR_LABELS: Record<PaymentProviderVendor, string> = {
  grow: 'Grow (משולם)',
  tranzila: 'Tranzila',
  meshulam: 'Meshulam',
  icount: 'iCount',
  morning: 'Morning (Green Invoice)',
  invoice4u: 'Invoice4u',
};

export const SIGNING_STATUS_LABELS: Record<SigningStatus, string> = {
  pending: 'ממתין',
  sent: 'נשלח',
  opened: 'נפתח',
  declined: 'נדחה',
  revoked: 'בוטל',
  signed: 'נחתם',
  expired: 'פג תוקף',
};
