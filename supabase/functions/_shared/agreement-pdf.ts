import { PDFDocument, rgb, StandardFonts } from 'npm:pdf-lib@1.17.1';
import type { PDFFont } from 'npm:pdf-lib@1.17.1';
import fontkit from 'npm:@pdf-lib/fontkit@1.1.1';
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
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
  const page = doc.addPage([595, 842]);
  const latin = await doc.embedFont(StandardFonts.Helvetica);
  const latinBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const hebrewBytes = await loadHebrewFontBytes();
  const hebrew = await doc.embedFont(hebrewBytes, { subset: true });
  const { width, height } = page.getSize();
  let y = height - 50;

  const pickFont = (text: string, bold: boolean): PDFFont => {
    if (hasHebrew(text)) return hebrew;
    return bold ? latinBold : latin;
  };

  const draw = (text: string, size = 11, bold = false) => {
    const font = pickFont(text, bold);
    page.drawText(text, {
      x: 50,
      y,
      size,
      font,
      color: rgb(0.15, 0.15, 0.2),
      maxWidth: width - 100,
    });
    y -= size + 8;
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
      : [['נחתם ב', String(link.signed_at || new Date().toISOString())] as [string, string]]),
    ['מזהה', String(link.token || '—').slice(0, 24)],
  ];

  for (const [label, value] of rows) {
    draw(`${label}: ${value}`, 11);
  }

  let clauses = '';
  try {
    const hidden = link.hidden_details ? JSON.parse(String(link.hidden_details)) : null;
    if (hidden?.agreement_clauses) clauses = String(hidden.agreement_clauses);
  } catch {
    /* ignore */
  }
  if (clauses.trim()) {
    y -= 6;
    draw('סעיפי הסכם:', 12, true);
    for (const line of clauses.split('\n').slice(0, 24)) {
      if (y < 120) break;
      draw(line.slice(0, 90), 10);
    }
  }

  const sig = link.signature_data as { image?: string } | string | null;
  const imageData =
    typeof sig === 'string'
      ? sig
      : sig && typeof sig === 'object'
        ? sig.image
        : null;

  if (!isPreview && imageData && typeof imageData === 'string' && imageData.includes('base64,')) {
    try {
      const b64 = imageData.split('base64,')[1];
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const png = await doc.embedPng(bytes).catch(() => null);
      const jpg = png ? null : await doc.embedJpg(bytes).catch(() => null);
      const img = png || jpg;
      if (img) {
        y -= 10;
        draw('חתימה:', 12, true);
        const maxW = 220;
        const scale = Math.min(maxW / img.width, 80 / img.height);
        page.drawImage(img, {
          x: 50,
          y: Math.max(40, y - img.height * scale),
          width: img.width * scale,
          height: img.height * scale,
        });
      }
    } catch (e) {
      console.warn('Could not embed signature image', e);
    }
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

/** Build PDF, upload to signed-contracts, update pdf_url. Returns signed URL. */
export async function generateAndStoreAgreementPdf(
  supabase: SupabaseClient,
  link: Record<string, unknown>,
  opts?: { mode?: AgreementPdfMode; forceRegenerate?: boolean },
): Promise<string | null> {
  const mode = opts?.mode ?? 'signed';
  const id = String(link.id);
  if (mode === 'signed' && link.pdf_url && !opts?.forceRegenerate) {
    return String(link.pdf_url);
  }

  const pdfBytes = await buildAgreementPdfBytes(link, mode);
  const brokerFolder = String(link.broker_id || 'public');
  const path =
    mode === 'preview' ? `${brokerFolder}/preview/${id}.pdf` : `${brokerFolder}/${id}.pdf`;
  const bucket = 'signed-contracts';

  const { error: uploadError } = await supabase.storage
    .from(bucket)
    .upload(path, pdfBytes, {
      contentType: 'application/pdf',
      upsert: mode === 'preview',
    });

  if (uploadError) {
    console.error('Upload error:', uploadError);
    return null;
  }

  const { data: signed } = await supabase.storage.from(bucket).createSignedUrl(path, 60 * 60 * 24 * 30);

  const pdfUrl = signed?.signedUrl || path;

  if (mode === 'signed') {
    await supabase.from('signing_links').update({ pdf_url: pdfUrl }).eq('id', id);
  }

  return pdfUrl;
}

/** Issue a fresh download URL for an existing signed object without regenerating PDF bytes. */
export async function refreshSignedPdfDownloadUrl(
  supabase: SupabaseClient,
  link: Record<string, unknown>,
): Promise<string | null> {
  const id = String(link.id);
  const brokerFolder = String(link.broker_id || 'public');
  const path = `${brokerFolder}/${id}.pdf`;
  const { data: signed, error } = await supabase.storage
    .from('signed-contracts')
    .createSignedUrl(path, 60 * 60 * 24 * 7);

  if (error || !signed?.signedUrl) {
    return link.pdf_url ? String(link.pdf_url) : null;
  }

  await supabase.from('signing_links').update({ pdf_url: signed.signedUrl }).eq('id', id);
  return signed.signedUrl;
}