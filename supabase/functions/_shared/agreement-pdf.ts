import { PDFDocument, rgb, StandardFonts } from 'npm:pdf-lib@1.17.1';
import type { PDFFont } from 'npm:pdf-lib@1.17.1';
import fontkit from 'npm:@pdf-lib/fontkit@1.1.1';
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { issueSignedPdfUrl, signedPdfPath } from './signing-access.ts';
import { HEBREW_FONT_B64 } from './hebrew-font-b64.ts';
import { computeCommissionTotals, DEAL_TYPE_LABELS } from './brokerage-commission.ts';

let hebrewFontBytesPromise: Promise<Uint8Array> | null = null;

async function loadHebrewFontBytes(): Promise<Uint8Array> {
  if (!hebrewFontBytesPromise) {
    hebrewFontBytesPromise = Promise.resolve(
      Uint8Array.from(atob(HEBREW_FONT_B64), (c) => c.charCodeAt(0)),
    );
  }
  return hebrewFontBytesPromise;
}

function hasHebrew(text: string): boolean {
  return /[\u0590-\u05FF]/.test(text);
}

function dealTypeLabel(dealType: string | null): string {
  return DEAL_TYPE_LABELS[dealType || ''] || dealType || '—';
}

function agreementTypeLabel(t: string | null): string {
  const map: Record<string, string> = {
    exclusive: 'בלעדי',
    open: 'פתוח',
    mediation: 'תיווך',
  };
  return map[t || ''] || t || '—';
}

export type AgreementPdfMode = 'preview' | 'signed';

export async function buildAgreementPdfBytes(
  link: Record<string, unknown>,
  mode: AgreementPdfMode = 'signed',
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  let page = doc.addPage([595, 842]);
  const latin = await doc.embedFont(StandardFonts.Helvetica);
  const latinBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const hebrewBytes = await loadHebrewFontBytes();
  const hebrew = await doc.embedFont(hebrewBytes, { subset: true });
  const { width, height } = page.getSize();
  let y = height - 50;

  const pickFont = (text: string, bold: boolean): PDFFont => {
    if (hasHebrew(text) || text.includes('₪')) return hebrew;
    return bold ? latinBold : latin;
  };

  const draw = (text: string, size = 11, bold = false) => {
    const font = pickFont(text, bold);
    const lines: string[] = [];
    let line = '';
    for (const char of text) {
      if (char === '\n' || font.widthOfTextAtSize(line + char, size) > width - 100) {
        lines.push(line);
        line = '';
      }
      if (char !== '\n' && char !== '\r') line += char;
    }
    lines.push(line);
    for (const part of lines) {
      if (y < 85) {
        page = doc.addPage([595, 842]);
        y = height - 50;
      }
      page.drawText(part, { x: 50, y, size, font, color: rgb(0.15, 0.15, 0.2) });
      y -= size + 8;
    }
  };

  page.drawRectangle({
    x: 0,
    y: height - 70,
    width,
    height: 70,
    color: rgb(0.23, 0.51, 0.96),
  });
  const isPreview = mode === 'preview';
  page.drawText(isPreview ? 'NexEstate — תצוגה מקדימה (לא חתום)' : 'NexEstate — הסכם חתום', {
    x: 50,
    y: height - 42,
    size: 18,
    font: hebrew,
    color: rgb(1, 1, 1),
  });
  y = height - 100;

  draw(isPreview ? 'הסכם תיווך — ללא חתימה' : 'אישור חתימה דיגיטלית', 14, true);
  y -= 6;

  const commission = computeCommissionTotals(link);
  const rows: [string, string][] = [
    ['שם הלקוח', String(link.client_name || '—')],
    ['טלפון', String(link.client_phone || '—')],
    ['דוא״ל', String(link.client_email || '—')],
    ['ת.ז.', String(link.signer_id_number || '—')],
    ['סוג עסקה', dealTypeLabel(link.deal_type as string | null)],
    ['הסכם', agreementTypeLabel(link.agreement_type as string | null)],
    ['תיאור נכס', String(link.property_description || '—')],
    ['כתובת', String(link.exact_address || link.property_address || '—')],
    ['שווי / שכירות', link.price != null ? `${link.price} ₪` : '—'],
    ['עמלת תיווך', commission.summary],
    ['מתווך', String(link.broker_name || '—')],
    ...(isPreview
      ? [['סטטוס', 'ממתין לחתימת הלקוח'] as [string, string]]
      : [['נחתם ב', String(link.signed_at)] as [string, string]]),
    ['מזהה', String(link.id || '—')],
  ];

  for (const [label, value] of rows) {
    draw(`${label}: ${value}`, 11);
  }

  let clauses = '';
  try {
    const hidden = typeof link.hidden_details === 'string' ? JSON.parse(link.hidden_details) : link.hidden_details;
    if (hidden?.agreement_clauses) clauses = String(hidden.agreement_clauses);
  } catch {
    if (!isPreview) throw new Error('Unreadable agreement details');
  }
  if (clauses.trim()) {
    y -= 6;
    draw('סעיפי הסכם:', 12, true);
    draw(clauses, 10);
  }

  const sig = link.signature_data as { image?: string } | string | null;
  const imageData =
    typeof sig === 'string'
      ? sig
      : sig && typeof sig === 'object'
        ? sig.image
        : null;

  if (!isPreview) {
    if (!link.signed_at || typeof imageData !== 'string' || !/^data:image\/(png|jpeg);base64,/.test(imageData)) {
      throw new Error('Missing original signature image');
    }
    const bytes = Uint8Array.from(atob(imageData.split(',')[1]), (c) => c.charCodeAt(0));
    const image = imageData.startsWith('data:image/png;') ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
    if (y < 160) {
      page = doc.addPage([595, 842]);
      y = height - 50;
    }
    draw('חתימה:', 12, true);
    const scale = Math.min(220 / image.width, 80 / image.height);
    page.drawImage(image, { x: 50, y: y - image.height * scale, width: image.width * scale, height: image.height * scale });
  }

  if (isPreview) {
    page.drawText('מסמך זה אינו הסכם חתום — לשימוש פנימי בלבד', {
      x: 50,
      y: 52,
      size: 10,
      font: hebrew,
      color: rgb(0.75, 0.35, 0.2),
    });
  }

  page.drawText('הופק באמצעות NexEstate — חתימה דיגיטלית', {
    x: 50,
    y: 30,
    size: 8,
    font: hebrew,
    color: rgb(0.5, 0.5, 0.55),
  });

  return doc.save();
}

/** Store a new PDF. Recovery never updates the original agreement. */
export async function generateAndStoreAgreementPdf(
  supabase: SupabaseClient,
  link: Record<string, unknown>,
  opts?: { mode?: AgreementPdfMode; recovery?: boolean },
): Promise<string | null> {
  const mode = opts?.mode ?? 'signed';
  const path = signedPdfPath(link, mode === 'preview');
  if (!path || (mode === 'signed' && (link.status !== 'signed' || !link.signed_at))) return null;
  if (opts?.recovery && (mode !== 'signed' || link.pdf_url != null || !link.signature_data)) return null;
  if (mode === 'signed' && link.pdf_url) return refreshSignedPdfDownloadUrl(supabase, link);

  const pdfBytes = await buildAgreementPdfBytes(link, mode);
  const bucket = 'signed-contracts';

  const { error: uploadError } = await supabase.storage
    .from(bucket)
    .upload(path, pdfBytes, {
      contentType: 'application/pdf',
      upsert: mode === 'preview',
    });

  if (uploadError) return null;
  // Manual recovery writes only the missing object. Never update the agreement or send email.
  if (opts?.recovery) return issueSignedPdfUrl(supabase, link, 300);
  if (mode === 'signed') return refreshSignedPdfDownloadUrl(supabase, link);
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 300);
  return error ? null : data?.signedUrl ?? null;
}

/** Issue a fresh download URL for an existing signed object without regenerating PDF bytes. */
export async function refreshSignedPdfDownloadUrl(
  supabase: SupabaseClient,
  link: Record<string, unknown>,
): Promise<string | null> {
  const url = await issueSignedPdfUrl(supabase, link, 60 * 60 * 24 * 7);
  if (!url) return null;
  const { error } = await supabase.from('signing_links').update({ pdf_url: url }).eq('id', link.id);
  return error ? null : url;
}
