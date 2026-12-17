const standInModules = import.meta.glob<string>(
  '../../../fixtures/ai-lease/synthetic/*.stand-in.txt',
  { query: '?raw', import: 'default' },
);

/** טוען טקסט סינתטי לתצוגה לצד חילוץ — ללא קריאת Storage. */
export async function loadStandInText(standInFile: string): Promise<string> {
  const matchKey = Object.keys(standInModules).find((k) => k.replace(/\\/g, '/').endsWith(standInFile));
  if (!matchKey) {
    return `[לא נמצא קובץ סינתטי: ${standInFile}]\n\nכל התוכן פיקטיבי — אין לפרש כחוזה אמיתי.`;
  }
  const loader = standInModules[matchKey];
  return loader();
}