import { parsePropertyLocationFromText } from './entityNormalize';

export function isImplausibleExtractedAddress(value: string | null | undefined): boolean {
  const t = (value ?? '').trim();
  if (t.length < 6) return true;
  if (/^(בחודש|שנת|בחודש\s*\d)/i.test(t)) return true;
  if (!/[\d\u05D0-\u05EA]/.test(t)) return true;
  if (/^\d{1,2}\s*,/.test(t)) return true;
  return false;
}

export function resolveBestPropertyAddress(
  fullText: string,
  current: string | null | undefined,
  buildingLine?: string | null,
): { formatted?: string; city?: string; floor?: number } {
  if (current && !isImplausibleExtractedAddress(current)) {
    const parsed = parsePropertyLocationFromText(current);
    if (parsed.formattedAddress) {
      return { formatted: parsed.formattedAddress, city: parsed.city, floor: parsed.floor };
    }
  }
  let loc = parsePropertyLocationFromText(fullText);
  if (!loc.formattedAddress && buildingLine) {
    loc = parsePropertyLocationFromText(buildingLine);
  }
  if (loc.formattedAddress) {
    return { formatted: loc.formattedAddress, city: loc.city, floor: loc.floor };
  }
  return {};
}