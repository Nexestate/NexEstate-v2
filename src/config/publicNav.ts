import type { LucideIcon } from 'lucide-react';
import {
  BadgeCheck,
  Building2,
  Calculator,
  Calendar,
  Film,
  HardHat,
  LayoutGrid,
  Map,
  Megaphone,
  Search,
  Store,
  Target,
  TrendingUp,
  Users,
} from 'lucide-react';

export type PublicNavLink = { to: string; label: string; icon: LucideIcon };

export type PublicNavGroup = {
  id: string;
  label: string;
  icon: LucideIcon;
  children: PublicNavLink[];
};

/** Desktop/mobile public header — only routes that exist in App.tsx. */
export const PUBLIC_NAV_GROUPS: PublicNavGroup[] = [
  {
    id: 'search',
    label: 'חיפוש נכסים',
    icon: Search,
    children: [
      { to: '/market?type=sale', label: 'נכסים למכירה', icon: LayoutGrid },
      { to: '/market?type=rent', label: 'נכסים להשכרה', icon: LayoutGrid },
      { to: '/market?category=מסחרי', label: 'מסחרי', icon: Store },
      { to: '/reels', label: 'סרטונים', icon: Film },
      { to: '/auctions', label: 'מכירות פומביות', icon: Calendar },
      { to: '/opportunities', label: 'הזדמנויות', icon: Target },
    ],
  },
  {
    id: 'advertisers',
    label: 'למפרסמים',
    icon: Megaphone,
    children: [
      { to: '/register', label: 'פרסום נכס', icon: Megaphone },
      { to: '/solutions/owners', label: 'פתרונות לבעלי נכס', icon: Building2 },
    ],
  },
  {
    id: 'pro',
    label: 'פתרונות מקצועיים',
    icon: Building2,
    children: [
      { to: '/solutions/brokers', label: 'מתווכים', icon: Users },
      { to: '/solutions/agencies', label: 'משרדי תיווך', icon: Building2 },
      { to: '/solutions/managers', label: 'מנהלי נכסים', icon: LayoutGrid },
      { to: '/solutions/buyers', label: 'רוכשי נכסים', icon: Users },
    ],
  },
  {
    id: 'tools',
    label: 'מידע וכלים',
    icon: Calculator,
    children: [
      { to: '/prices', label: 'מחירי שוק', icon: TrendingUp },
      { to: '/calculator', label: 'מחשבון תשואה', icon: Calculator },
      { to: '/deals', label: 'מפת עסקאות (תכנון)', icon: Map },
      { to: '/players?type=brokers', label: 'מתווכים', icon: Users },
      { to: '/players?type=receivers', label: 'כונסי נכסים', icon: BadgeCheck },
      { to: '/players?type=developers', label: 'יזמים', icon: HardHat },
    ],
  },
];

export const PUBLIC_HELP_LINKS: PublicNavLink[] = [
  { to: '/help', label: 'עזרה למבקרים', icon: Users },
  { to: '/help#faq', label: 'שאלות נפוצות', icon: Users },
  { to: '/contact', label: 'יצירת קשר', icon: Users },
];

export const PUBLIC_FOOTER_SECTIONS: Record<string, { label: string; to: string }[]> = {
  'חיפוש נכסים': [
    { label: 'נכסים למכירה', to: '/market?type=sale' },
    { label: 'נכסים להשכרה', to: '/market?type=rent' },
    { label: 'מכירות פומביות', to: '/auctions' },
    { label: 'סרטוני נכסים', to: '/reels' },
  ],
  פתרונות: [
    { label: 'למתווכים', to: '/solutions/brokers' },
    { label: 'למשרדי תיווך', to: '/solutions/agencies' },
    { label: 'לבעלי נכסים', to: '/solutions/owners' },
    { label: 'למנהלי נכסים', to: '/solutions/managers' },
    { label: 'לרוכשי נכסים', to: '/solutions/buyers' },
  ],
  משפטי: [
    { label: 'תנאי שימוש', to: '/terms' },
    { label: 'מדיניות פרטיות', to: '/privacy' },
    { label: 'עוגיות', to: '/cookies' },
    { label: 'תנאי פרסום', to: '/listing-terms' },
    { label: 'נגישות', to: '/accessibility' },
  ],
};