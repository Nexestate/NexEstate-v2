export type InvoiceExtraction = {
  vendor: string | null;
  invoice_number: string | null;
  invoice_date: string | null;
  amount: number | null;
  vat_amount: number | null;
  currency: 'ILS';
  confidence: number;
  source_snippet: string;
};

export function invoiceNetAmount(total: number | null, vat: number | null): number | null {
  if (total == null || vat == null || !Number.isFinite(total) || !Number.isFinite(vat) ||
      total <= 0 || vat < 0 || vat >= total) return null;
  return Math.round((total - vat) * 100) / 100;
}

function first(text: string, patterns: RegExp[]): { value: string; index: number } | null {
  for (const re of patterns) {
    const m = text.match(re);
    if (m?.[1]?.trim()) return { value: m[1].trim(), index: m.index ?? 0 };
  }
  return null;
}

function amount(raw: string | undefined): number | null {
  if (!raw) return null;
  const n = Number(raw.replace(/[,\s₪]/g, ''));
  return Number.isFinite(n) ? n : null;
}

function toIso(raw: string | undefined): string | null {
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const dmy = raw.match(/^(\d{1,2})[./](\d{1,2})[./](\d{2,4})$/);
  if (!dmy) return null;
  const year = dmy[3]!.length === 2 ? `20${dmy[3]}` : dmy[3]!;
  return `${year}-${dmy[2]!.padStart(2, '0')}-${dmy[1]!.padStart(2, '0')}`;
}

export function parseInvoiceText(text: string): InvoiceExtraction {
  const vendor = first(text, [
    /(?:ספק|עוסק|vendor|supplier|from)\s*[:：\-]\s*([^\n]{2,80})/i,
    /חשבונית\s*(?:מס|קבלה)?\s*מאת\s*([^\n]{2,80})/i,
    /(?:הופק(?:ה)?\s*ע["״']י|issued\s*by)\s*([^\n]{2,80})/i,
  ]);
  const number = first(text, [
    /(?:מספר\s*חשבונית|חשבונית\s*מס['׳]?\s*|invoice\s*(?:no|number|#))\s*[:：\-]?\s*([A-Za-z0-9\-\/]{2,40})/i,
  ]);
  const date = first(text, [
    /(?:תאריך|date)\s*[:：\-]?\s*(\d{1,2}[./]\d{1,2}[./]\d{2,4}|\d{4}-\d{2}-\d{2})/i,
  ]);
  const total = first(text, [
    /(?:סה["״']כ|לתשלום|total|amount\s*due)\s*[:：\-]?\s*₪?\s*([\d,.]+)/i,
    /(?:סכום(?:\s*החשבונית)?|amount)\s*[:：\-]?\s*₪?\s*([\d,.]+)/i,
  ]);
  const vat = first(text, [/(?:מע["״']מ|VAT)\s*[:：\-]?\s*₪?\s*([\d,.]+)/i]);
  const hits = [vendor, number, date, total].filter(Boolean).length;
  return {
    vendor: vendor?.value ?? null,
    invoice_number: number?.value ?? null,
    invoice_date: toIso(date?.value),
    amount: amount(total?.value),
    vat_amount: amount(vat?.value),
    currency: 'ILS',
    confidence: hits >= 3 ? 0.72 : hits >= 1 ? 0.45 : 0.15,
    source_snippet: text.replace(/\s+/g, ' ').slice(0, 140),
  };
}
