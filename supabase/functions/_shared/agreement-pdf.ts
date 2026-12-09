import fontkit from 'npm:@pdf-lib/fontkit@1.1.1';
import { PDFDocument, rgb, StandardFonts } from 'npm:pdf-lib@1.17.1';
import type { PDFFont } from 'npm:pdf-lib@1.17.1';
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import bidiFactory from 'npm:bidi-js@1.0.3';
import { notoSansHebrewFontBytes } from './hebrew-font-data.ts';

const bidi = bidiFactory();

function hasHebrew(text: string): boolean {
  return /[\u0590-\u05FF]/.test(text);
}

/** Visual order for RTL text in pdf-lib (LTR drawing model). */
export function visualRtl(text: string): string {
  if (!hasHebrew(text)) return text;
  const levels = bidi.getEmbeddingLevels(text, 1);
  return bidi.getReorderedString(text, levels);
}

function dealTypeLabelHe(dealType: string | null): string {
  const map: Record<string, string> = {
    sale: 'מכירה',
    rent: 'השכרה',
    exclusive: 'בלעדיות',
  };
  return map[dealType || ''] || dealType || '—';
}

function agreementTypeLabelHe(t: string | null): string {
  const map: Record<string, string> = {
    exclusive: 'בלעדי',
    open: 'פתוח',
    mediation: 'תיווך',
    lease_renewal: 'חידוש שכירות',
  };
  return map[t || ''] || t || '—';
}

export type PdfStoreResult = {
  pdfUrl: string | null;
  status: 'ready' | 'failed' | 'unchanged';
  created: boolean;
  error?: string;
};

export async function buildAgreementPdfBytes(link: Record<string, unknown>): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const page = doc.addPage([595, 842]);
  const latin = await doc.embedFont(StandardFonts.Helvetica);
  const hebrew = await doc.embedFont(notoSansHebrewFontBytes());
  const { width, height } = page.getSize();
  const margin = 50;
  let y = height - margin;

  const pickFont = (text: string) => (hasHebrew(text) ? hebrew : latin);

  const textWidth = (text: string, size: number, font: PDFFont) => font.widthOfTextAtSize(text, size);

  const drawRtl = (text: string, size = 11, font = hebrew, color = rgb(0.15, 0.15, 0.2)) => {
    const vis = visualRtl(text);
    const w = textWidth(vis, size, font);
    page.drawText(vis, {
      x: width - margin - w,
      y,
      size,
      font,
      color,
      maxWidth: width - margin * 2,
    });
    y -= size + 8;
  };

  const drawWrappedRtl = (text: string, size = 10) => {
    const vis = visualRtl(text);
    const maxW = width - margin * 2;
    const words = vis.split(/\s+/);
    let line = '';
    for (const word of words) {
      const trial = line ? `${line} ${word}` : word;
      if (textWidth(trial, size, hebrew) > maxW && line) {
        drawRtl(line, size);
        line = word;
      } else {
        line = trial;
      }
    }
    if (line) drawRtl(line, size);
  };

  page.drawRectangle({
    x: 0,
    y: height - 72,
    width,
    height: 72,
    color: rgb(0.23, 0.51, 0.96),
  });
  const title = 'NexEstate — הסכם חתום';
  const titleVis = visualRtl(title);
  const titleW = textWidth(titleVis, 18, hebrew);
  page.drawText(titleVis, {
    x: width - margin - titleW,
    y: height - 48,
    size: 18,
    font: hebrew,
    color: rgb(1, 1, 1),
  });
  y = height - 100;

  const agreementType = String(link.agreement_type || '');
  drawRtl(agreementType === 'lease_renewal' ? 'אישור חידוש שכירות' : 'אישור חתימה על הסכם', 14);
  y -= 4;

  const rows: [string, string][] = [
    ['שם הלקוח', String(link.client_name || '—')],
    ['טלפון', String(link.client_phone || '—')],
    ['אימייל', String(link.client_email || '—')],
    ['ת.ז. / ח.פ', String(link.signer_id_number || '—')],
    ['סוג עסקה', dealTypeLabelHe(link.deal_type as string | null)],
    ['סוג הסכם', agreementTypeLabelHe(agreementType)],
    ['נכס', String(link.property_description || link.exact_address || '—')],
    ['כתובת', String(link.exact_address || link.property_address || '—')],
    ['מחיר', link.price != null ? `${link.price} ₪` : '—'],
    [
      'עמלה',
      link.commission_percent != null ? `${link.commission_percent}%` : '—',
    ],
    ['מתווך', String(link.broker_name || '—')],
    ['נחתם בתאריך', String(link.signed_at || new Date().toISOString())],
    ['מזהה', String(link.token || '—').slice(0, 24)],
  ];

  for (const [label, value] of rows) {
    const line = `${label}: ${value}`;
    drawRtl(line, 11, pickFont(line));
  }

  const terms = String(link.custom_agreement_text || '').trim();
  if (terms) {
    y -= 6;
    drawRtl('תנאים:', 12);
    drawWrappedRtl(terms, 10);
  }

  const sig = link.signature_data as { image?: string } | string | null;
  const imageData =
    typeof sig === 'string' ? sig : sig && typeof sig === 'object' ? sig.image : null;

  if (imageData && typeof imageData === 'string' && imageData.includes('base64,')) {
    try {
      const b64 = imageData.split('base64,')[1];
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const png = await doc.embedPng(bytes).catch(() => null);
      const jpg = png ? null : await doc.embedJpg(bytes).catch(() => null);
      const img = png || jpg;
      if (img) {
        y -= 8;
        drawRtl('חתימה:', 12);
        const maxW = 220;
        const scale = Math.min(maxW / img.width, 80 / img.height);
        const imgW = img.width * scale;
        const imgH = img.height * scale;
        page.drawImage(img, {
          x: width - margin - imgW,
          y: Math.max(48, y - imgH),
          width: imgW,
          height: imgH,
        });
        y = Math.max(48, y - imgH) - 10;
      }
    } catch (e) {
      console.warn('Could not embed signature image', e);
    }
  }

  const foot = 'מסמך פנימי — NexEstate חתימה דיגיטלית. אינו מסמך מס רשמי.';
  const footVis = visualRtl(foot);
  const footW = textWidth(footVis, 8, hebrew);
  page.drawText(footVis, {
    x: width - margin - footW,
    y: 28,
    size: 8,
    font: hebrew,
    color: rgb(0.5, 0.5, 0.55),
  });

  return doc.save();
}

async function refreshSignedUrl(
  supabase: SupabaseClient,
  path: string,
): Promise<string | null> {
  const { data: signed, error } = await supabase.storage
    .from('signed-contracts')
    .createSignedUrl(path, 60 * 60 * 24 * 30);
  if (error) {
    console.error('createSignedUrl:', error);
    return null;
  }
  return signed?.signedUrl ?? null;
}

async function storageObjectExists(
  supabase: SupabaseClient,
  folder: string,
  filename: string,
): Promise<boolean> {
  const { data, error } = await supabase.storage.from('signed-contracts').list(folder, {
    search: filename,
    limit: 5,
  });
  if (error) return false;
  return (data ?? []).some((f) => f.name === filename);
}

async function markPdfStatus(
  supabase: SupabaseClient,
  linkId: string,
  pdfUrl: string | null,
  status: string,
  error?: string,
): Promise<void> {
  const patch: Record<string, unknown> = { pdf_url: pdfUrl };
  // Optional columns (DRAFT migration) — ignored on prod until approved.
  patch.pdf_generation_status = status;
  patch.pdf_generation_error = error ?? null;
  patch.pdf_generated_at = status === 'ready' || status === 'unchanged' ? new Date().toISOString() : null;
  const { error: upErr } = await supabase.from('signing_links').update(patch).eq('id', linkId);
  if (upErr && !String(upErr.message).includes('pdf_generation_status')) {
    await supabase.from('signing_links').update({ pdf_url: pdfUrl }).eq('id', linkId);
  }
}

/** Build PDF and store in signed-contracts. Does not change signature_data. Skips overwrite unless forceRegenerate. */
export async function generateAndStoreAgreementPdf(
  supabase: SupabaseClient,
  link: Record<string, unknown>,
  options?: { forceRegenerate?: boolean },
): Promise<PdfStoreResult> {
  const id = String(link.id);
  const brokerFolder = String(link.broker_id || 'public');
  const path = `${brokerFolder}/${id}.pdf`;
  const force = options?.forceRegenerate === true;

  if (!force) {
    const exists = await storageObjectExists(supabase, brokerFolder, `${id}.pdf`);
    if (exists || link.pdf_url) {
      const pdfUrl = await refreshSignedUrl(supabase, path);
      if (pdfUrl) {
        await markPdfStatus(supabase, id, pdfUrl, 'unchanged');
        return { pdfUrl, status: 'unchanged', created: false };
      }
    }
  }

  try {
    const pdfBytes = await buildAgreementPdfBytes(link);
    const { error: uploadError } = await supabase.storage.from('signed-contracts').upload(path, pdfBytes, {
      contentType: 'application/pdf',
      upsert: force,
    });

    if (uploadError) {
      console.error('Upload error:', uploadError);
      await markPdfStatus(supabase, id, link.pdf_url as string | null, 'failed', uploadError.message);
      return { pdfUrl: null, status: 'failed', created: false, error: uploadError.message };
    }

    const pdfUrl = await refreshSignedUrl(supabase, path);
    if (!pdfUrl) {
      await markPdfStatus(supabase, id, null, 'failed', 'signed_url_failed');
      return { pdfUrl: null, status: 'failed', created: false, error: 'signed_url_failed' };
    }

    await markPdfStatus(supabase, id, pdfUrl, 'ready');
    return { pdfUrl, status: 'ready', created: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('buildAgreementPdfBytes:', err);
    await markPdfStatus(supabase, id, link.pdf_url as string | null, 'failed', msg);
    return { pdfUrl: null, status: 'failed', created: false, error: msg };
  }
}