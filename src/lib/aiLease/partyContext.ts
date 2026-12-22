export type PartyRole = 'tenant' | 'landlord' | 'signatory' | 'guarantor' | 'unknown';

const SIGNATORY_MARKERS = [
  'מורשה חתימה',
  'מורשי החתימה',
  'מורשי חתימה',
  'מורשי החתומה',
  'מורשי חתומה',
  'authorized signatory',
  'ע"י מורש',
  'ע״י מורש',
];

const TENANT_MARKERS = ['ובין:', 'ובין', 'השוכר', 'שם השוכר', 'שם השוכרת', 'הצד השוכר', 'tenant', 'לבין'];

const LANDLORD_MARKERS = ['המשכיר', 'מצד אחד', 'landlord', 'בין:', 'בין '];

function lastMarkerIndex(haystack: string, markers: string[]): number {
  let best = -1;
  for (const marker of markers) {
    const idx = haystack.lastIndexOf(marker);
    if (idx > best) best = idx;
  }
  return best;
}

/** Which party label is closest before `index` in the document. */
export function partyRoleBefore(text: string, index: number, windowSize = 160): PartyRole {
  const before = text.slice(Math.max(0, index - windowSize), index).toLowerCase();
  const signatoryAt = lastMarkerIndex(before, SIGNATORY_MARKERS);
  const tenantAt = lastMarkerIndex(before, TENANT_MARKERS);
  const landlordAt = lastMarkerIndex(before, LANDLORD_MARKERS);
  const guarantorAt = Math.max(before.lastIndexOf('הערב'), before.lastIndexOf('ערב'));
  const max = Math.max(signatoryAt, tenantAt, landlordAt, guarantorAt);
  if (max < 0) return 'unknown';
  if (max === signatoryAt) return 'signatory';
  if (max === guarantorAt) return 'guarantor';
  if (max === tenantAt && tenantAt >= landlordAt) return 'tenant';
  if (max === landlordAt) return 'landlord';
  return 'unknown';
}

export function isPersonalIdLabelNear(text: string, index: number): boolean {
  const window = text.slice(Math.max(0, index - 24), index + 12);
  return /(?:ת\.?\s*ז\.?|תז|מספר\s*זהות|ID(?:\s*number)?)/i.test(window);
}

export function isCompanyIdLabelNear(text: string, index: number): boolean {
  const window = text.slice(Math.max(0, index - 28), index + 16);
  return /(?:ח\.?\s*[פףם]\.?|ח\.ם\.?|חברה\s*פרטית|company\s*(?:no|number)|ע\.?\s*מ\.?)/i.test(window);
}

export function extractTenantPartyBlock(text: string): { name?: string; companyNumber?: string; lineIndex: number } {
  const between =
    text.match(/(?:ובין|לבין)\s*[:：]?\s*([^\n]+בע["״'׳]?מ[^\n]*)/i) ??
    text.match(/(?:מצד\s*שני)[^\n]{0,80}\n\s*([^\n]+בע["״'׳]?מ[^\n]*)/i) ??
    text.match(/(?:ובין|לבין)\s*[:：]?\s*\n\s*([^\n]+בע["״'׳]?מ[^\n]*)/i) ??
    text.match(/(?:ובין|לבין)\s*[:：]?\s*([^\n]{8,120})/i) ??
    text.match(/מצד\s*שני[^\n]{0,40}\n\s*([^\n]+בע["״'׳]?מ[^\n]*)/i) ??
    text.match(/(?:^|\n)\s*(?:השוכר|tenant)\s*[:：\-]\s*([^\n]{2,120})/i);
  if (!between?.[1]) return { lineIndex: -1 };
  const line = between[1].replace(/\s+/g, ' ').trim();
  const namePart = line
    .replace(/\s*(?:ח\.?\s*[פףם]\.?|ח\.ם\.?)\s*[:：]?\s*\d{5,9}.*$/i, '')
    .replace(/\s*ע"י.*$/i, '')
    .trim();
  const hpLabeled = line.match(/(?:ח\.?\s*[פףם]\.?|ח\.ם\.?|p\.?\s*m\.?)\s*[:：]?\s*(\d{8,9})/i);
  let companyNumber = hpLabeled?.[1];
  if (companyNumber && companyNumber.length === 9 && companyNumber.startsWith('31') && hpLabeled) {
    companyNumber = `5${companyNumber.slice(1)}`;
  } else if (companyNumber && companyNumber.length === 8 && companyNumber.startsWith('3') && hpLabeled) {
    companyNumber = `5${companyNumber}`;
  }
  if (!companyNumber) {
    const bare = line.match(/\b([345]\d{8})\b/);
    companyNumber = bare?.[1];
  }
  return {
    name: namePart.length > 2 ? namePart : undefined,
    companyNumber,
    lineIndex: between.index ?? -1,
  };
}

function repairCompanyNumberFromOcr(raw: string): string | undefined {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 9) return digits;
  if (digits.length === 8 && digits.startsWith('3')) return `5${digits}`;
  if (digits.length > 9) {
    for (let i = 0; i <= digits.length - 9; i++) {
      const slice = digits.slice(i, i + 9);
      if (/^[345]\d{8}$/.test(slice)) return slice;
    }
    return digits.slice(-9);
  }
  return undefined;
}

export function extractLandlordOpeningBlock(text: string): { name?: string; companyNumber?: string } {
  const header = text.slice(0, Math.min(text.length, 1400));
  const tenantStart = header.search(/(?:^|\n)\s*(?:השוכר|(?:ובין|לבין)\s*[:：]|מצד\s*שני)/i);
  const preTenant =
    tenantStart > 0 ? header.slice(0, tenantStart) : tenantStart === 0 ? '' : header.split(/(?:מצד\s*אחד)/i)[0] ?? header;
  if (!preTenant.trim()) return {};
  const nameLine =
    preTenant.match(/([^\n]{8,110}בע["״'׳]?מ)/i) ??
    preTenant.match(/([^\n]{8,110})\s*(?:ח\.?\s*[פףם]\.?|ח\.ם\.?|ה\.ם\.?)/i);
  const rawName = nameLine?.[1]
    ?.replace(/^[\s‎\u200e\u200f]+/, '')
    .replace(/^[^\u0590-\u05FFa-zA-Z]+/, '')
    .replace(/^(?:המשכיר|landlord)\s*[:：\-]?\s*/i, '')
    .trim();
  const name = rawName?.replace(/\s+/g, ' ').slice(0, 80);
  const hpNear = preTenant.match(/(?:ח\.?\s*[פףם]\.?|ח\.ם\.?|ה\.ם\.?)\s*[:：]?\s*([^\n]{5,24})/i);
  const companyNumber = hpNear?.[1] ? repairCompanyNumberFromOcr(hpNear[1]) : undefined;
  const tenantHp = extractTenantPartyBlock(text).companyNumber;
  const fallbackHp = [...preTenant.matchAll(/(\d{9})/g)]
    .map((m) => m[1])
    .find((n) => /^[345]\d{8}$/.test(n) && n !== tenantHp);
  return {
    name: name && name.length > 4 ? name.replace(/^[\s‎\u200e\u200f\d.\-]+/, '').trim() : undefined,
    companyNumber: fallbackHp ?? companyNumber,
  };
}