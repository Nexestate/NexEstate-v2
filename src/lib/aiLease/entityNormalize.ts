/** Shared normalization for parties, identifiers, and property location (lease import + matching). */

export function repairOcrBusinessMarkers(text: string): string {
  return text
    .replace(/(?:^|[^A-Za-zא-ת])(p\s*\.?\s*m\s*\.?)(?=\s*[:：]?\s*\d)/gim, ' ח.פ. ')
    .replace(/(?:^|[^A-Za-zא-ת])(p\s*\.?\s*m)(?=\s*\d{8,9})/gim, 'ח.פ.')
    .replace(/אמדטק/g, 'אמרטק')
    .replace(/הידוע\s*$/gi, '')
    .replace(/בלונוה/gi, 'בקומה');
}

export function stripCompanyNumberFromName(name: string): { name: string; companyNumber?: string } {
  let cleaned = name.replace(/\s+/g, ' ').trim();
  const inlineHp =
    cleaned.match(/(?:ח\.פ\.?|ח\.ם\.?|p\.?\s*m\.?)\s*[:：]?\s*(\d{8,9})/i) ??
    cleaned.match(/\b(\d{9})\b(?=[^.]{0,2}$)/);
  const companyNumber = inlineHp?.[1];
  cleaned = cleaned
    .replace(/\s*(?:ח\.פ\.?|ח\.ם\.?|p\.?\s*m\.?)\s*[:：]?\s*\d{8,9}.*$/i, '')
    .replace(/\s*\d{8,9}\s*$/i, '')
    .replace(/\s+(?:הידוע|hereinafter).*$/i, '')
    .trim();
  return { name: cleaned, companyNumber };
}

export type ParsedPropertyLocation = {
  street?: string;
  buildingNumber?: string;
  city?: string;
  floor?: number;
  formattedAddress?: string;
};

export function parsePropertyLocationFromText(text: string): ParsedPropertyLocation {
  const haystack = text.slice(0, 14_000);
  const floorHit = haystack.match(/ב(?:קומה|לונוה)\s*(\d{1,2})/i);

  const patterns = [
    /(?:ברחוב|רחוב|ברח['׳]?)\s*(ה?[א-ת][א-ת"'\-]{1,18})\s+(\d{1,4})[^\n]{0,36}(?:ב|בעיר|,)\s*([א-ת][א-ת\s"'-]{2,20})/i,
    /(?:המושכר|הנכס)[^\n]{0,50}(?:ברחוב|ברח['׳]?)\s*(ה?[א-ת][א-ת"'\-]{1,18})\s+(\d{1,4})[^\n]{0,30}(?:ב|בעיר|,)\s*([א-ת]{3,18})/i,
    /(ה?[א-ת][א-ת"'\-]{2,16})\s+(\d{1,4})\s+ב(כרמיאל|[א-ת][א-ת\s"'-]{2,18})/i,
    /(ה?[א-ת][א-ת"'\-]{2,16})\s+(\d{1,4})\s*,\s*ב?(כרמיאל|[א-ת][א-ת"'-]{2,18})/i,
    /ב(?:רחוב|רח['׳]?)\s*(ה?[א-ת][א-ת"'\-]{2,18})\s+(\d{1,4})[^\n]{0,28}ב(כרמיאל|[א-ת][א-ת"'-]{2,18})/i,
  ];

  for (const re of patterns) {
    const m = haystack.match(re);
    if (!m) continue;
    const street = (m[1] ?? '').replace(/\s+/g, ' ').trim();
    const buildingNumber = m[2]?.trim();
    let city = (m[3] ?? '').replace(/\s+/g, ' ').trim();
    city = city.replace(/\s*בקומה.*$/i, '').replace(/[.,;:]+$/g, '').trim();
    if (street.length < 2 || city.length < 2) continue;
    if (/^ב?קומה$/i.test(city)) continue;
    if (/^(שנת|חודש|בחודש)$/i.test(city) || city.length < 3) continue;
    const formattedAddress = `${street} ${buildingNumber}, ${city}`;
    return {
      street,
      buildingNumber,
      city,
      floor: floorHit ? Number(floorHit[1]) : undefined,
      formattedAddress,
    };
  }

  return { floor: floorHit ? Number(floorHit[1]) : undefined };
}

/** Prefer company tenant display over signatory personal name. */
export function resolveTenantDisplayName(input: {
  blockName?: string;
  companyName?: string;
  regexName?: string;
  signatoryName?: string;
}): { display_name: string; company_name?: string } {
  const block = input.blockName ? stripCompanyNumberFromName(input.blockName) : null;
  const companyRaw = input.companyName ?? (block?.name && /בע"מ|בעמ|ltd/i.test(block.name) ? block.name : undefined);
  const company = companyRaw ? stripCompanyNumberFromName(companyRaw).name : undefined;
  const regex = input.regexName?.trim();
  const signatory = input.signatoryName?.trim();

  if (company && company.length > 3) {
    return { display_name: company, company_name: company };
  }
  if (block?.name && /בע"מ|בעמ|ltd/i.test(block.name)) {
    return { display_name: block.name, company_name: block.name };
  }
  if (regex && signatory && regex === signatory && block?.name) {
    return { display_name: block.name, company_name: /בע"מ|בעמ/i.test(block.name) ? block.name : company };
  }
  if (regex && signatory && regex.trim() === signatory.trim() && !company && !block?.name) {
    return { display_name: 'לא זוהה שם שוכר', company_name: company };
  }
  if (regex && !signatory) return { display_name: regex, company_name: company };
  if (block?.name) return { display_name: block.name, company_name: company };
  return { display_name: regex && regex !== signatory ? regex : 'לא זוהה שם שוכר', company_name: company };
}