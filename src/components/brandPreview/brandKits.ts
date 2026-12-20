/** Wave 2026 — שישה כיווני מיתוג חדשים (לא A/B/C הישנות). */
export type BrandKitId = 'n1' | 'n2' | 'n3' | 'n4' | 'n5' | 'n6';

export type BrandKitTokens = {
  id: BrandKitId;
  titleHe: string;
  subtitleHe: string;
  logoSvg: string;
  logoMarkSvg: string;
  logoMonoSvg: string;
  faviconSvg: string;
  light: {
    bg: string;
    surface: string;
    border: string;
    text: string;
    muted: string;
    primary: string;
    primaryFg: string;
    accent: string;
    success: string;
  };
  dark: {
    bg: string;
    surface: string;
    border: string;
    text: string;
    muted: string;
    primary: string;
    primaryFg: string;
    accent: string;
    success: string;
  };
};

const W = '/brand-alternatives/wave-2026';

export const BRAND_KITS: BrandKitTokens[] = [
  {
    id: 'n1',
    titleHe: '1 — אות N גאומטרית',
    subtitleHe: 'סמל מופשט בינלאומי, ניגודיות גבוהה, מתאים לפביקון קטן.',
    logoSvg: `${W}/n1-geometric.svg`,
    logoMarkSvg: `${W}/n1-geometric.svg`,
    logoMonoSvg: `${W}/n1-geometric-mono.svg`,
    faviconSvg: `${W}/n1-geometric.svg`,
    light: {
      bg: '#f8fafc',
      surface: '#ffffff',
      border: '#e2e8f0',
      text: '#0f172a',
      muted: '#64748b',
      primary: '#0f172a',
      primaryFg: '#f8fafc',
      accent: '#2563eb',
      success: '#059669',
    },
    dark: {
      bg: '#020617',
      surface: '#0f172a',
      border: '#1e293b',
      text: '#f1f5f9',
      muted: '#94a3b8',
      primary: '#f8fafc',
      primaryFg: '#0f172a',
      accent: '#60a5fa',
      success: '#34d399',
    },
  },
  {
    id: 'n2',
    titleHe: '2 — וורדמארק טיפוגרפי',
    subtitleHe: 'מיתוג מילולי נקי ל-SaaS פרימיום, בלי סמל מורכב.',
    logoSvg: `${W}/n2-wordmark.svg`,
    logoMarkSvg: `${W}/n2-wordmark.svg`,
    logoMonoSvg: `${W}/n2-wordmark.svg`,
    faviconSvg: `${W}/n1-geometric.svg`,
    light: {
      bg: '#fafafa',
      surface: '#ffffff',
      border: '#e5e5e5',
      text: '#171717',
      muted: '#737373',
      primary: '#2563eb',
      primaryFg: '#ffffff',
      accent: '#0f172a',
      success: '#16a34a',
    },
    dark: {
      bg: '#0a0a0a',
      surface: '#171717',
      border: '#262626',
      text: '#fafafa',
      muted: '#a3a3a3',
      primary: '#3b82f6',
      primaryFg: '#0a0a0a',
      accent: '#e5e5e5',
      success: '#4ade80',
    },
  },
  {
    id: 'n3',
    titleHe: '3 — קשת אדריכלית',
    subtitleHe: 'קווי מתאר מופשטים — מבנה ושטח בלי אייקון גנרי של בית.',
    logoSvg: `${W}/n3-arch.svg`,
    logoMarkSvg: `${W}/n3-arch.svg`,
    logoMonoSvg: `${W}/n3-arch.svg`,
    faviconSvg: `${W}/n3-arch.svg`,
    light: {
      bg: '#f4f7fb',
      surface: '#ffffff',
      border: '#d9e2ef',
      text: '#1e293b',
      muted: '#64748b',
      primary: '#1e3a8a',
      primaryFg: '#ffffff',
      accent: '#3b82f6',
      success: '#0d9488',
    },
    dark: {
      bg: '#0b1220',
      surface: '#111827',
      border: '#1f2937',
      text: '#e2e8f0',
      muted: '#94a3b8',
      primary: '#60a5fa',
      primaryFg: '#0b1220',
      accent: '#818cf8',
      success: '#2dd4bf',
    },
  },
  {
    id: 'n4',
    titleHe: '4 — מונוגרם NE',
    subtitleHe: 'שילוב אותיות NexEstate — זיהוי חזק באפליקציה ובתפריט.',
    logoSvg: `${W}/n4-ne-monogram.svg`,
    logoMarkSvg: `${W}/n4-ne-monogram.svg`,
    logoMonoSvg: `${W}/n4-ne-monogram.svg`,
    faviconSvg: `${W}/n4-ne-monogram.svg`,
    light: {
      bg: '#f9fafb',
      surface: '#ffffff',
      border: '#e5e7eb',
      text: '#111827',
      muted: '#6b7280',
      primary: '#111827',
      primaryFg: '#f9fafb',
      accent: '#2563eb',
      success: '#10b981',
    },
    dark: {
      bg: '#030712',
      surface: '#111827',
      border: '#1f2937',
      text: '#f3f4f6',
      muted: '#9ca3af',
      primary: '#f3f4f6',
      primaryFg: '#111827',
      accent: '#60a5fa',
      success: '#34d399',
    },
  },
  {
    id: 'n5',
    titleHe: '5 — מודולרי (מערכת ניהול)',
    subtitleHe: 'רשת מודולים — נכסים, חוזים, כספים ותפעול.',
    logoSvg: `${W}/n5-modular.svg`,
    logoMarkSvg: `${W}/n5-modular.svg`,
    logoMonoSvg: `${W}/n5-modular.svg`,
    faviconSvg: `${W}/n5-modular.svg`,
    light: {
      bg: '#f0f9ff',
      surface: '#ffffff',
      border: '#bae6fd',
      text: '#0c4a6e',
      muted: '#0369a1',
      primary: '#0ea5e9',
      primaryFg: '#ffffff',
      accent: '#6366f1',
      success: '#059669',
    },
    dark: {
      bg: '#082f49',
      surface: '#0c4a6e',
      border: '#155e75',
      text: '#e0f2fe',
      muted: '#7dd3fc',
      primary: '#38bdf8',
      primaryFg: '#082f49',
      accent: '#a5b4fc',
      success: '#2dd4bf',
    },
  },
  {
    id: 'n6',
    titleHe: '6 — מינימל אורביט',
    subtitleHe: 'נקודות ומסלול — ניהול מחובר בלי אותיות ובלי קלישאות נדל״ן.',
    logoSvg: `${W}/n6-orbit.svg`,
    logoMarkSvg: `${W}/n6-orbit.svg`,
    logoMonoSvg: `${W}/n6-orbit.svg`,
    faviconSvg: `${W}/n6-orbit.svg`,
    light: {
      bg: '#ffffff',
      surface: '#f8fafc',
      border: '#e2e8f0',
      text: '#0f172a',
      muted: '#64748b',
      primary: '#2563eb',
      primaryFg: '#ffffff',
      accent: '#0f172a',
      success: '#16a34a',
    },
    dark: {
      bg: '#0f172a',
      surface: '#1e293b',
      border: '#334155',
      text: '#f8fafc',
      muted: '#94a3b8',
      primary: '#3b82f6',
      primaryFg: '#0f172a',
      accent: '#e2e8f0',
      success: '#4ade80',
    },
  },
];

export function brandKitById(id: BrandKitId): BrandKitTokens {
  return BRAND_KITS.find((k) => k.id === id) ?? BRAND_KITS[0]!;
}