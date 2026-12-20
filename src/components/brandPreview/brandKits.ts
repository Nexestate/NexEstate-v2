export type BrandKitId = 'a' | 'b' | 'c';

export type BrandKitTokens = {
  id: BrandKitId;
  titleHe: string;
  subtitleHe: string;
  logoSvg: string;
  logoPng192: string;
  favicon32: string;
  /** Scoped CSS variables for preview shell */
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

export const BRAND_KITS: BrandKitTokens[] = [
  {
    id: 'a',
    titleHe: 'חלופה א׳ — מודרני וטכנולוגי',
    subtitleHe: 'כחול עסקי, קווים חדים וממשק SaaS — אידיאלי לצוותים תפעוליים.',
    logoSvg: '/brand-alternatives/option-a-plot.svg',
    logoPng192: '/brand-alternatives/option-a-plot-192.png',
    favicon32: '/brand-alternatives/option-a-plot-32.png',
    light: {
      bg: '#f8fafc',
      surface: '#ffffff',
      border: '#e2e8f0',
      text: '#0f172a',
      muted: '#64748b',
      primary: '#2563eb',
      primaryFg: '#ffffff',
      accent: '#0ea5e9',
      success: '#059669',
    },
    dark: {
      bg: '#0b1220',
      surface: '#111827',
      border: '#1f2937',
      text: '#f1f5f9',
      muted: '#94a3b8',
      primary: '#3b82f6',
      primaryFg: '#0b1220',
      accent: '#38bdf8',
      success: '#34d399',
    },
  },
  {
    id: 'b',
    titleHe: 'חלופה ב׳ — פרימיום נקי (השראת Bspace)',
    subtitleHe: 'רקע בהיר, היררכיה חדה, כרטיסים דקים — מקצועי ללא העתקת מותג.',
    logoSvg: '/brand-alternatives/option-b-keystone.svg',
    logoPng192: '/brand-alternatives/option-b-keystone-192.png',
    favicon32: '/brand-alternatives/option-b-keystone-32.png',
    light: {
      bg: '#f4f6f8',
      surface: '#ffffff',
      border: '#dde3ea',
      text: '#111418',
      muted: '#5c6570',
      primary: '#1d4ed8',
      primaryFg: '#ffffff',
      accent: '#6366f1',
      success: '#0d9488',
    },
    dark: {
      bg: '#0a0e14',
      surface: '#121820',
      border: '#243041',
      text: '#eef2f7',
      muted: '#9aa6b5',
      primary: '#60a5fa',
      primaryFg: '#0a0e14',
      accent: '#818cf8',
      success: '#2dd4bf',
    },
  },
  {
    id: 'c',
    titleHe: 'חלופה ג׳ — נדל״ן ונכסים',
    subtitleHe: 'גוונים טבעיים ואמון — מותג המזוהה עם ניהול נכסים ושטחים.',
    logoSvg: '/brand-alternatives/option-c-floorplan.svg',
    logoPng192: '/brand-alternatives/option-c-floorplan-192.png',
    favicon32: '/brand-alternatives/option-c-floorplan-32.png',
    light: {
      bg: '#f7f6f2',
      surface: '#fffcf7',
      border: '#e7e2d8',
      text: '#1c1917',
      muted: '#6b645c',
      primary: '#0f766e',
      primaryFg: '#ffffff',
      accent: '#ca8a04',
      success: '#15803d',
    },
    dark: {
      bg: '#141310',
      surface: '#1c1a16',
      border: '#2e2a24',
      text: '#f5f2eb',
      muted: '#a8a196',
      primary: '#2dd4bf',
      primaryFg: '#0f1412',
      accent: '#fbbf24',
      success: '#4ade80',
    },
  },
];

export function brandKitById(id: BrandKitId): BrandKitTokens {
  return BRAND_KITS.find((k) => k.id === id) ?? BRAND_KITS[1]!;
}