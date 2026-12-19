import type { ComponentType } from 'react';

export type UserRole =
  | 'superadmin'
  | 'admin'
  | 'broker'
  | 'buyer'
  | 'developer'
  | 'owner'
  | 'investor'
  | 'manager'
  | 'receiver'
  | 'partner';

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  phone?: string | null;
  role: UserRole;
  company?: string | null;
  license_number?: string | null;
  business_name?: string | null;
  tax_id?: string | null;
  bank_name?: string | null;
  bank_branch?: string | null;
  bank_account?: string | null;
  bank_account_holder?: string | null;
  invoice_footer?: string | null;
  avatar_url?: string;
  created_at?: string;
}

/** Production ENUM @ schema.sql — mixed_use/warehouse: see supabase/draft pending migration */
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
export type PropertyVisibility = 'private' | 'public' | 'off_market' | 'auction';

export type PermissionLevel = 'view' | 'edit' | 'admin';

export interface ManagedProperty {
  id: string;
  title: string;
  address: string;
  city: string;
  totalUnits: number;
  occupiedUnits: number;
  monthlyIncome: number;
}

export interface SharedProperty {
  id: string;
  title: string;
  address: string;
  city: string;
  permissionLevel: PermissionLevel;
  sharedByName: string;
}

export interface NavItem {
  to: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  end?: boolean;
  addNew?: string;
  /** aria-label לכפתור + (למשל מכרז) */
  addNewLabel?: string;
  /** ניווט ישיר לטופס יצירה כשאין QuickAdd מתאים */
  addNewTo?: string;
  adminOnly?: boolean;
  aiLeaseImportOnly?: boolean;
}

export interface NavSection {
  title: string;
  items: NavItem[];
}

export type { PaymentMethod, PaymentStatus } from './domain';
export { PAYMENT_METHOD_LABELS, PAYMENT_STATUS_LABELS } from './domain';
