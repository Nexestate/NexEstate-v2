import {
  BarChart3,
  Bell,
  Building2,
  CalendarClock,
  CheckCircle,
  ClipboardList,
  Clock,
  FileSignature,
  Film,
  Gavel,
  Headphones,
  Home,
  Search,
  LayoutDashboard,
  Settings,
  Share2,
  Shield,
  MessageSquare,
  Receipt,
  Sparkles,
  Target,
  Upload,
  User,
  Users,
  Wrench,
  XCircle,
} from 'lucide-react';
import type { NavSection } from '../types';

export const BROKER_NAV: NavSection[] = [
  {
    title: 'ראשי',
    items: [
      { to: '/broker', label: 'לוח בקרה', icon: LayoutDashboard, end: true },
      { to: '/broker/search', label: 'חיפוש מרכזי', icon: Search },
      { to: '/broker/actions', label: 'מרכז פעולות', icon: CalendarClock },
      { to: '/broker/notifications', label: 'התראות', icon: Bell },
    ],
  },
  {
    title: 'ניהול נדל"ן',
    items: [
      { to: '/broker/properties', label: 'נכסים מנוהלים', icon: Building2, addNew: 'property' },
      {
        to: '/broker/lease-import',
        label: 'ייבוא חוזה',
        icon: Sparkles,
        aiLeaseImportOnly: true,
        addNewTo: '/broker/lease-import',
        addNewLabel: 'ייבוא חוזה חדש',
      },
      { to: '/broker/lease-drafts', label: 'טיוטות חוזה', icon: FileSignature, addNewTo: '/broker/lease-drafts', addNewLabel: 'יצירת טיוטה' },
      { to: '/broker/invoices', label: 'חשבוניות', icon: Receipt, addNewTo: '/broker/invoices', addNewLabel: 'הוספת חשבונית' },
      { to: '/broker/assistant', label: 'עוזר תפעולי', icon: MessageSquare },
      { to: '/broker/reports', label: 'דוחות וניתוחים', icon: BarChart3 },
      { to: '/broker/vendors', label: 'ספקי תחזוקה', icon: Wrench, addNewTo: '/broker/vendors', addNewLabel: 'הוספת ספק' },
    ],
  },
  {
    title: 'שיווק ותיווך',
    items: [
      { to: '/broker/marketing-listings', label: 'נכסים לשיווק', icon: Home, addNew: 'marketing_property' },
      { to: '/broker/marketing-performance', label: 'ביצועי שיווק', icon: BarChart3 },
      { to: '/broker/video-studio', label: 'סטודיו וידאו', icon: Film },
      {
        to: '/broker/auctions',
        label: 'מכירות פומביות',
        icon: Gavel,
        addNew: 'auction',
        addNewLabel: 'יצירת מכרז חדש',
      },
    ],
  },
  {
    title: 'ניהול עסקי',
    items: [
      { to: '/broker/clients', label: 'לקוחות', icon: Users, addNew: 'client' },
      { to: '/broker/leads', label: 'לידים', icon: Target, addNew: 'lead' },
      { to: '/broker/tasks', label: 'משימות', icon: ClipboardList, addNew: 'task' },
      { to: '/broker/agreements', label: 'הסכמי תיווך וחתימות', icon: FileSignature },
    ],
  },
  {
    title: 'חשבון',
    items: [
      { to: '/broker/profile', label: 'פרופיל', icon: User },
      { to: '/broker/settings', label: 'הגדרות', icon: Settings },
      { to: '/broker/settings?tab=support', label: 'תמיכה', icon: Headphones },
      { to: '/admin', label: 'לוח בקרה אדמין', icon: Shield, adminOnly: true },
      { to: '/admin/support', label: 'פניות ותמיכה', icon: Headphones, adminOnly: true },
    ],
  },
];

export const BUYER_NAV: NavSection[] = [
  {
    title: '',
    items: [
      { to: '/buyer', label: 'לוח בקרה', icon: LayoutDashboard, end: true },
      { to: '/buyer/shared', label: 'נכסים ששותפו', icon: Home },
      { to: '/buyer/notifications', label: 'התראות', icon: Bell },
      { to: '/buyer/settings', label: 'הגדרות', icon: Settings },
    ],
  },
];

/** Partners / managers invited to shared properties — no CRM or property search */
export const PARTNER_NAV: NavSection[] = [
  {
    title: 'ראשי',
    items: [
      { to: '/broker', label: 'לוח בקרה', icon: LayoutDashboard, end: true },
      { to: '/broker/properties', label: 'נכסים ששותפו', icon: Building2 },
      { to: '/broker/notifications', label: 'התראות', icon: Bell },
    ],
  },
  {
    title: 'חשבון',
    items: [
      { to: '/broker/profile', label: 'הפרופיל שלי', icon: User },
      { to: '/broker/settings', label: 'הגדרות', icon: Settings },
    ],
  },
];

export function getNavSectionsForRole(role: import('../types').UserRole): NavSection[] {
  if (role === 'partner' || role === 'manager') return PARTNER_NAV;
  if (role === 'buyer') return BUYER_NAV;
  if (role === 'admin' || role === 'superadmin') return ADMIN_NAV;
  return BROKER_NAV;
}

export function getMobileNavVariant(
  role: import('../types').UserRole,
): 'broker' | 'buyer' | 'admin' | 'partner' {
  if (role === 'buyer') return 'buyer';
  if (role === 'partner' || role === 'manager') return 'partner';
  if (role === 'admin' || role === 'superadmin') return 'admin';
  return 'broker';
}

export const ADMIN_NAV: NavSection[] = [
  {
    title: '',
    items: [
      { to: '/admin', label: 'לוח בקרה', icon: LayoutDashboard, end: true },
      { to: '/admin/properties', label: 'ניהול נכסים', icon: Building2 },
      { to: '/admin/users', label: 'ניהול משתמשים', icon: Users },
      { to: '/admin/shares', label: 'שיתופי נכסים', icon: Share2 },
      { to: '/admin/support', label: 'פניות ותמיכה', icon: Headphones },
      { to: '/admin/import', label: 'ייבוא עסקאות', icon: Upload },
    ],
  },
  {
    title: 'סטטוס מהיר',
    items: [
      { to: '/admin/pending', label: 'ממתינים לאישור', icon: Clock },
      { to: '/admin/approved', label: 'מאושרים היום', icon: CheckCircle },
      { to: '/admin/rejected', label: 'דחויים היום', icon: XCircle },
    ],
  },
  {
    title: 'חשבון',
    items: [
      { to: '/broker', label: 'חזרה לדשבורד', icon: Home },
      { to: '/admin/settings', label: 'הגדרות', icon: Settings },
    ],
  },
];
